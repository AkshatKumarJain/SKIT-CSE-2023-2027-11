import type { createUserDTO, IUpdateProfile, IUser } from "./user.type";
import userModel from "./user.model";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";
import { loadAuth } from "../../config/auth";
import crypto from "node:crypto";
import { redisClient } from "../../config/redis";
import { sendEmail } from "../../config/nodemailer";
import { uploadOnCloudinary } from "../../config/cloudinary";
import Student from "../students/student.model";
import { requireSection } from "../students/student.section";
import Teacher from "../teachers/teacher.model";
const PASSWORD_RESET_TTL_SECONDS = 5 * 60;
// Earlier reset records used the wrong expiry unit. Only accept newly issued links.
const PASSWORD_RESET_KEY_PREFIX = "password-reset:v2:";

const CONSUME_RESET_TOKEN_SCRIPT = `
    if redis.call("GET", KEYS[1]) == ARGV[1] then
        return redis.call("DEL", KEYS[1])
    end
    return 0
`;

function invalidResetToken() {
    return new AppError("Invalid or expired reset link. Request a new link.", 400, ERROR_CODES.INVALID_TOKEN);
}

function publicProfile(user: IUser) {
    const { _id, name, email, phoneNo, department, profilePhotoUrl, role } = user;
    return { _id, name, email, phoneNo, department, profilePhotoUrl, role };
}

function setupCodeMatches(value: string, configuredCode: string) {
    const hash = (code: string) => crypto.createHash("sha256").update(code).digest();
    return crypto.timingSafeEqual(hash(value), hash(configuredCode));
}

function emailAlreadyRegistered() {
    return new AppError("User Email already exists.", 409, ERROR_CODES.USER_ALREADY_EXISTS);
}

class UserService {

    private async createAccount(data: Pick<IUser, "name" | "email" | "password" | "role" | "department"> & Partial<Pick<IUser, "phoneNo">>) {
        const email = data.email.trim().toLowerCase();
        if (await userModel.exists({ email })) throw emailAlreadyRegistered();

        try {
            return await userModel.create({ ...data, email });
        } catch (error) {
            if (error && typeof error === "object" && "code" in error && error.code === 11000) {
                throw emailAlreadyRegistered();
            }
            throw error;
        }
    }

    async registerAdmin(body: Record<string, unknown>) {
        const configuredCode = process.env.ADMIN_SETUP_CODE?.trim();
        if (!configuredCode) {
            throw new AppError("Admin registration is disabled.", 403, ERROR_CODES.FORBIDDEN);
        }

        const { name, email, password, department, phoneNo, setupCode } = body;
        if (typeof setupCode !== "string" || !setupCodeMatches(setupCode.trim(), configuredCode)) {
            throw new AppError("Invalid admin setup code.", 403, ERROR_CODES.FORBIDDEN);
        }
        if (typeof name !== "string" || !name.trim() || typeof department !== "string" || !department.trim()) {
            throw new AppError("Name and department are required.", 400, ERROR_CODES.VALIDATION_ERROR);
        }
        if (typeof email !== "string" || !/^[^\s@]+@skit\.ac\.in$/i.test(email.trim())) {
            throw new AppError("Please use your SKIT college email.", 400, ERROR_CODES.VALIDATION_ERROR);
        }
        if (typeof password !== "string" || password.length < 8 || password.length > 15) {
            throw new AppError("Password must contain 8 to 15 characters.", 400, ERROR_CODES.VALIDATION_ERROR);
        }
        if (phoneNo !== undefined && (typeof phoneNo !== "string" || !/^\d{10}$/.test(phoneNo))) {
            throw new AppError("Enter a valid 10-digit mobile number.", 400, ERROR_CODES.VALIDATION_ERROR);
        }

        const admin = await this.createAccount({
            name: name.trim(), email, password, department: department.trim(), phoneNo: phoneNo ?? "", role: "admin",
        });
        return publicProfile(admin);
    }

    async getAdminProfile(userId: string) {
        const admin = await userModel.findOne({ _id: userId, role: "admin" });
        if (!admin) throw new AppError("Admin account not found.", 404, ERROR_CODES.USER_NOT_FOUND);
        return publicProfile(admin);
    }

    async getAdminOverview() {
        const [studentCount, mentorCount] = await Promise.all([
            Student.countDocuments(),
            Teacher.countDocuments({ isMentor: true }),
        ]);
        return { studentCount, mentorCount };
    }

    async createUser(data: createUserDTO) {
        const { name, email, password, role, department, semester, rollNumber, isTeamLeader, designation, specialization, skills, isMentor, isLabFaculty } = data;
        if (role === "admin") {
            return this.registerAdmin({ ...data });
        }
        if (role !== "student" && role !== "teacher") {
            throw new AppError("Choose a valid user role.", 400, ERROR_CODES.VALIDATION_ERROR);
        }
        if (role === "student") {
            const semesterNumber = Number(semester);
            if (!rollNumber || (semesterNumber !== 7 && semesterNumber !== 8)) {
                throw new AppError("Roll number and semester are required.", 403, ERROR_CODES.VALIDATION_ERROR);
            }
            const section = requireSection(data.section);
            const user = await this.createAccount({ name, email, password, role, department });
            return Student.create({
                userId: user._id, rollNumber, semester: semesterNumber, section, isTeamLeader: isTeamLeader ?? false,
            });
        }

        if (!designation) {
            throw new AppError("Designation is required", 403, ERROR_CODES.VALIDATION_ERROR);
        }
        const user = await this.createAccount({ name, email, password, role, department });
        return Teacher.create({
            userId: user._id,
            designation,
            specialization: specialization ?? [],
            skills: skills ?? [],
            isMentor: isMentor ?? false,
            isLabFaculty: isLabFaculty ?? false,
        });
    }
    async login(email: string, password: string) {
        const findUser = await userModel.findOne({ email: email.trim().toLowerCase() });
        if(!findUser)
        {
            throw new AppError("User with this email doesn't exist", 404, ERROR_CODES.USER_NOT_FOUND);
        }
        const checkPassword = await findUser.comparePassword(password);
        if(!checkPassword)
        {
            throw new AppError("email or password is incorrect", 401, ERROR_CODES.INVALID_CREDENTIALS);
        }
        const { issueTokens } = await loadAuth();
        const { accessToken, refreshToken } = await issueTokens({ userId: findUser._id.toString(), role: findUser.role });
        if(!accessToken || !refreshToken)
        {
            throw new AppError("couldn't get tokens", 500, "");
        }
        return {accessToken, refreshToken};
    }

    async logout(userId: string, accessToken?: string) {
        const { blacklistToken, revokeAll } = await loadAuth();
        await revokeAll(userId);
        if (accessToken) await blacklistToken(accessToken);
    }

    async refresh(refreshToken: string){
        if (!refreshToken) {
            throw new AppError("Refresh token is required", 400, "REFRESH_TOKEN_REQUIRED");
        }

        try {
            // The auth package owns refresh-token storage and rotation. Do not
            // scan the application's Redis client before calling it.
            const { rotateRefreshToken } = await loadAuth();
            const rotatedTokens = await rotateRefreshToken(refreshToken);
            if (!rotatedTokens?.accessToken || !rotatedTokens?.refreshToken) {
                throw new AppError("Invalid or expired refresh token", 401, "INVALID_REFRESH_TOKEN");
            }
            return rotatedTokens;
        } catch (error) {
            if (error instanceof AppError) throw error;

            const message = error instanceof Error ? error.message : "";
            const invalidRefreshTokenErrors = [
                "Invalid or expired refresh token",
                "Invalid refresh token payload",
                "Invalid refresh token type",
                "Refresh token missing jti",
                "Refresh token invalid or already used",
            ];

            if (invalidRefreshTokenErrors.includes(message)) {
                throw new AppError("Invalid or expired refresh token", 401, "INVALID_REFRESH_TOKEN");
            }

            throw error;
        }
    }

    async forgotPassword(email: string) {
        const user = await userModel.findOne({ email });
        if (!user) return;

        const cacheKey = `${PASSWORD_RESET_KEY_PREFIX}${user._id}`;
        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        await redisClient.setEx(cacheKey, PASSWORD_RESET_TTL_SECONDS, tokenHash);

        const appBaseUrl = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "");
        const resetUrl = `${appBaseUrl}/reset-password/${rawToken}`;

        const emailResult = await sendEmail({
            from: process.env.SENDER_EMAIL,
            to: user.email,
            subject: "Reset password email",
            text: `Open this link to reset your password. It expires in 5 minutes: ${resetUrl}`,
        });

        if (!emailResult) {
            throw new AppError("could not send email", 503, "EMAIL_DELIVERY_FAILED");
        }
    }

    async resetPassword(newPassword: string, email: string, token: string) {
        if (!/^[a-f0-9]{64}$/.test(token)) {
            throw invalidResetToken();
        }

        const user = await userModel.findOne({ email });
        if (!user) {
            throw invalidResetToken();
        }

        const cacheKey = `${PASSWORD_RESET_KEY_PREFIX}${user._id}`;
        const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
        if (await redisClient.get(cacheKey) !== tokenHash) {
            throw invalidResetToken();
        }

        if (newPassword.length < 6 || newPassword.length > 15) {
            throw new AppError("Password must contain 6 to 15 characters.", 400, ERROR_CODES.VALIDATION_ERROR);
        }

        if (await user.comparePassword(newPassword)) {
            throw new AppError("New password must be different from the current password.", 422, ERROR_CODES.INVALID_CREDENTIALS);
        }

        // Claim the matching token atomically before saving so it can only be used once.
        const consumed = await redisClient.eval(CONSUME_RESET_TOKEN_SCRIPT, {
            keys: [cacheKey],
            arguments: [tokenHash],
        });
        if (consumed !== 1) {
            throw invalidResetToken();
        }

        user.password = newPassword;
        await user.save();
    }

    async updateUserProfile({userId, phoneNo, file}: IUpdateProfile) {
        const updatedData: Partial<Pick<IUser, "phoneNo" | "profilePhotoUrl" | "profilePhotoPublicId">> = {};
        if(phoneNo) updatedData.phoneNo = phoneNo;
        
        if(file)
        {
            const image = await this.uploadImage(file);
            updatedData.profilePhotoUrl = image.url;
            updatedData.profilePhotoPublicId = image.publicId;
        }

        const updatedUserProfile = await userModel.findByIdAndUpdate(userId, 
            {$set: updatedData},
            {returnDocument: "after"}
        );

        if(!updatedUserProfile)
        {
            throw new AppError("User not found", 400, ERROR_CODES.USER_NOT_FOUND);
        }
        return publicProfile(updatedUserProfile);
    }    

    async uploadImage(file: Express.Multer.File) {
        if(!file)
        {
            throw new AppError("File not provided", 403, ERROR_CODES.VALIDATION_ERROR);
        }
        const localFilePath = file.path;
        const cloudinaryResponse = await uploadOnCloudinary(localFilePath);

        if(!cloudinaryResponse)
        {
            throw new AppError("Cloudinary upload failed", 400, ERROR_CODES.FILE_UPLOAD_FAILED);
        }

        return {
            url: cloudinaryResponse.secure_url,
            publicId: cloudinaryResponse.public_id
        }
    }

    async changePassword(
        userId: string,
        currentPassword: string,
        newPassword: string,
        confirmPassword: string,
        accessToken?: string,
    ): Promise<void> {
        if ([currentPassword, newPassword, confirmPassword].some((value) => typeof value !== "string" || !value)) {
            throw new AppError("All fields are required", 400, ERROR_CODES.INVALID_CREDENTIALS);
        }

        if (newPassword !== confirmPassword) {
            throw new AppError("New password and confirm password do not match", 400, ERROR_CODES.INVALID_CREDENTIALS);
        }

        if (newPassword.length < 6 || newPassword.length > 15) {
            throw new AppError("Password must contain 6 to 15 characters.", 400, ERROR_CODES.VALIDATION_ERROR);
        }

        const user = await userModel.findById(userId).select("+password");
        if (!user) {
            throw new AppError("User not found", 404, ERROR_CODES.INVALID_CREDENTIALS);
        }

        if (!(await user.comparePassword(currentPassword))) {
            throw new AppError("Current password is incorrect", 401, ERROR_CODES.INVALID_CREDENTIALS);
        }
        if (await user.comparePassword(newPassword)) {
            throw new AppError("New password must be different from the current password", 400, ERROR_CODES.INVALID_CREDENTIALS);
        }

        user.password = newPassword;
        await user.save();
        await this.logout(userId, accessToken);
    }
}

export = new UserService();
