import Student from "./student.model";
import { requireSection } from "./student.section";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";
import userModel from "../users/user.model";

class studentService {
    async getStudentProfile(userId: string) {
        const findUser = await userModel.findById(userId);
        if(!findUser)
        {
            throw new AppError("No such user exists!", 404, ERROR_CODES.USER_NOT_FOUND);
        }
        const findStudent = await Student.findOne({userId})
        if(!findStudent)
        {
            throw new AppError("No such student exists!", 404, ERROR_CODES.STUDENT_NOT_FOUND);
        }
        const obj = {
            name: findUser.name, 
            email: findUser.email,
            phoneNo: findUser.phoneNo,
            department: findUser.department,
            profilePhotoUrl: findUser.profilePhotoUrl,
            rollNumber: findStudent.rollNumber,
            semester: findStudent.semester,
            section: findStudent.section ?? null
        }
        return obj;
    }

    async setMySection(userId: string, value: unknown) {
        const section = requireSection(value);
        const profile = await Student.findOneAndUpdate(
            { userId, section: { $in: [null, "", section] } },
            { $set: { section } },
            { returnDocument: "after", runValidators: true },
        );
        if (profile) return { section: profile.section };

        if (await Student.exists({ userId })) {
            throw new AppError("Your section is already set.", 409, ERROR_CODES.VALIDATION_ERROR);
        }
        throw new AppError("Student profile not found.", 404, ERROR_CODES.STUDENT_NOT_FOUND);
    }
};

export = new studentService();
