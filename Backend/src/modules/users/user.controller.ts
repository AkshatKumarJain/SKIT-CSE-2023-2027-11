import type { Request, Response } from "express";
import userService from "./user.service";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";

class UserController {

    async createUser(req: Request, res: Response): Promise<Response> {
        const { name, email, password, role, department } = req.body ?? {};
        if (typeof name !== "string" || !name.trim() || typeof email !== "string" || !email.trim() ||
            typeof password !== "string" || !password || !role || typeof department !== "string" || !department.trim()) {
            throw new AppError("All fields are required!", 403, "")
        }
        
        // check if the password lenght is of atleast 6 characters.
        if (password.length < 6) {
            throw new AppError("Password length must be of atleast 6 characters.", 403, "")
        }
        
        // check if the length of password exceed 15 characters.
        if (password.length > 15) {
            throw new AppError("Password length cannot exceed 15 characters.", 403, "")
        }

        const createdUser = await userService.createUser(req.body);
        return res.status(201).json({
            message: "User created successfully",
            data: createdUser
        })

    }

    async registerAdmin(req: Request, res: Response): Promise<Response> {
        const admin = await userService.registerAdmin(req.body ?? {});
        return res.status(201).json({ message: "Admin account created successfully.", data: admin });
    }

    async getAdminProfile(req: Request, res: Response): Promise<Response> {
        const userId = req.user?.userId;
        if (!userId) throw new AppError("Unauthorized", 401, ERROR_CODES.UNAUTHORIZED);

        const profile = await userService.getAdminProfile(userId);
        return res.json({ data: profile });
    }

    async getAdminOverview(_req: Request, res: Response): Promise<Response> {
        return res.json({ data: await userService.getAdminOverview() });
    }

    async login(req: Request, res: Response): Promise<Response> {
        const { email, password } = req.body ?? {};
        if(typeof email !== "string" || !email.trim() || typeof password !== "string" || !password)
        {
            throw new AppError("email and password are required", 400, ERROR_CODES.VALIDATION_ERROR);
        }
        const token = await userService.login(email, password);
        return res.status(200).json({
            token,
            message: "Success"
        })
    }

    async logout(req: Request, res: Response): Promise<Response> {
        const userId = req.user?.userId;
        if(!userId)
        {
            throw new AppError("userId is required", 404, ERROR_CODES.VALIDATION_ERROR);
        }
        await userService.logout(userId, req.get("authorization")?.split(" ")[1]);
        return res.status(200).json({
            data: userId,
            message: "user logout successful"
        });
    }

    async refresh(req: Request, res: Response): Promise<Response> {
        const {refreshToken} = req.body;
        if(!refreshToken)
        {
            throw new AppError("Invalid or empty refresh token", 404, ERROR_CODES.VALIDATION_ERROR);
        }
        const rotatedToken = await userService.refresh(refreshToken);
        return res.status(200).json({
            message: "token rotated successfully",
            newRefreshToken: rotatedToken 
        });
    }

    async forgotPassword(req: Request, res: Response): Promise<Response> {
        const { email } = req.body ?? {};
        if (typeof email !== "string" || !email.trim()) {
            throw new AppError("Email is required.", 400, ERROR_CODES.VALIDATION_ERROR);
        }

        await userService.forgotPassword(email.trim().toLowerCase());

        return res.status(200).json({
            message: "If this email exists, email will be sent.",
        });
    }
    
    async resetPassword(req: Request, res: Response): Promise<Response> {
        const { newPassword, email, token } = req.body ?? {};
        if (typeof newPassword !== "string" || !newPassword) {
            throw new AppError("New password is required.", 400, ERROR_CODES.VALIDATION_ERROR);
        }
        if (typeof email !== "string" || !email.trim()) {
            throw new AppError("Email is required.", 400, ERROR_CODES.VALIDATION_ERROR);
        }
        if (typeof token !== "string") {
            throw new AppError("Reset token is required.", 400, ERROR_CODES.INVALID_TOKEN);
        }

        await userService.resetPassword(newPassword, email.trim().toLowerCase(), token);

        return res.status(201).json({
            message: "Password has been changed successfully",
        });
    }

    async updateUserProfile(req: Request, res: Response): Promise<Response> {
        const userId = req.user?.userId;
        if(!userId)
        {
            throw new AppError("Empty token", 400, ERROR_CODES.INVALID_TOKEN);
        }

        const phoneNo = req.body?.phoneNo;
        const file = req.file;
        
        if (!phoneNo && !req.file) {
          return res.status(200).json({
            message: "Nothing to update"
          });
        }

        const updateProfile = await userService.updateUserProfile({ userId, phoneNo, file });
        if(!updateProfile)
        {
            throw new AppError("Couldn't update profile", 500, ERROR_CODES.INTERNAL_SERVER_ERROR);
        }
        return res.status(201).json({
            message: "User Profile updated successfully",
            data: updateProfile
        })
        
    }
    async changePassword(req: Request, res: Response): Promise<Response> {
        const { currentPassword, newPassword, confirmPassword } = req.body ?? {};
        const userId = req.user?.userId;

        if (!userId) {
            throw new AppError("Unauthorized", 401, ERROR_CODES.INVALID_CREDENTIALS);
        }

        await userService.changePassword(
            userId, currentPassword, newPassword, confirmPassword, req.get("authorization")?.split(" ")[1],
        );

        return res.status(200).json({
            success: true,
            message: "Password changed successfully. Please log in again."
        });
    }
}

export = new UserController();
