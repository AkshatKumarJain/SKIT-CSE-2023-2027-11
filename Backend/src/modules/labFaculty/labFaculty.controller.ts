import { Request, Response } from "express";
import labFacultyService from "./labFaculty.service";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";

const authenticatedUser = (req: Request): string => {
    const userId = req.user?.userId;
    if (!userId)
        throw new AppError("Authentication information is required", 401, ERROR_CODES.UNAUTHORIZED);
    return userId;
};

const requireRole = (req: Request, role: "teacher" | "admin"): string => {
    const userId = authenticatedUser(req);
    if (req.user?.role !== role)
        throw new AppError(`Only ${role} users can perform this action`, 403, ERROR_CODES.FORBIDDEN);
    return userId;
};

class LabFacultyController {
    // ---------- admin ----------

    async listTeachers(req: Request, res: Response): Promise<Response> {
        requireRole(req, "admin");
        return res.json({ success: true, data: await labFacultyService.listTeachers() });
    }

    async updateTeacherRoles(req: Request, res: Response): Promise<Response> {
        requireRole(req, "admin");
        return res.json({
            success: true,
            message: "Teacher roles updated",
            data: await labFacultyService.updateTeacherRoles(String(req.params.teacherId), req.body ?? {}),
        });
    }

    async listClasses(req: Request, res: Response): Promise<Response> {
        requireRole(req, "admin");
        return res.json({ success: true, data: await labFacultyService.listClasses() });
    }

    async listAssignments(req: Request, res: Response): Promise<Response> {
        requireRole(req, "admin");
        const { teacherId, department, semester, section } = req.query;
        return res.json({
            success: true,
            data: await labFacultyService.listAssignments({ teacherId, department, semester, section }),
        });
    }

    async assignTeacher(req: Request, res: Response): Promise<Response> {
        const adminId = requireRole(req, "admin");
        return res.status(201).json({
            success: true,
            message: "Lab faculty assigned",
            data: await labFacultyService.assignTeacher(adminId, req.body ?? {}),
        });
    }

    async removeAssignment(req: Request, res: Response): Promise<Response> {
        requireRole(req, "admin");
        return res.json({
            success: true,
            message: "Assignment removed",
            data: await labFacultyService.removeAssignment(String(req.params.assignmentId)),
        });
    }

    // ---------- teacher ----------

    async myRoles(req: Request, res: Response): Promise<Response> {
        const userId = requireRole(req, "teacher");
        return res.json({ success: true, data: await labFacultyService.getMyRoles(userId) });
    }

    async mySections(req: Request, res: Response): Promise<Response> {
        const userId = requireRole(req, "teacher");
        return res.json({ success: true, data: await labFacultyService.getMySections(userId) });
    }

    async sectionStudents(req: Request, res: Response): Promise<Response> {
        const userId = requireRole(req, "teacher");
        const { department, semester, section } = req.query;
        return res.json({
            success: true,
            data: await labFacultyService.getSectionStudents(userId, { department, semester, section }),
        });
    }
}

export = new LabFacultyController();
