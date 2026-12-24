import { Request, Response } from "express";
import projectSRSService from "./projectSRS.service";
import { isLabCoordinator } from "../projectPPTs/projectPPT.access";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";

const authenticatedUser = (req: Request) => {
    const userId = req.user?.userId;
    if (!userId)
        throw new AppError("Authentication information is required", 401, ERROR_CODES.UNAUTHORIZED);
    return userId;
};

const requireRole = (req: Request, role: "student" | "teacher" | "admin") => {
    const userId = authenticatedUser(req);
    if (req.user?.role !== role)
        throw new AppError(`Only ${role} users can perform this action`, 403, ERROR_CODES.FORBIDDEN);
    return userId;
};

// Lab faculty = teacher whose profile has isLabFaculty = true; the sections they may review come
// from their assignments.
const requireLabFaculty = async (req: Request) => {
    const userId = authenticatedUser(req);
    if (!(await isLabCoordinator(userId, req.user?.role)))
        throw new AppError("Only lab faculty can perform this action", 403, ERROR_CODES.FORBIDDEN);
    return userId;
};

class ProjectSRSController {
    async submitOrRevise(req: Request, res: Response): Promise<Response> {
        const userId = requireRole(req, "student");
        return res.status(201).json({
            success: true,
            message: "SRS uploaded successfully and sent for mentor review",
            data: await projectSRSService.submitOrRevise(userId, req.body, req.file),
        });
    }

    // Team leader and team members (read-only).
    async mySRS(req: Request, res: Response): Promise<Response> {
        const userId = requireRole(req, "student");
        return res.json({ success: true, data: await projectSRSService.getMySRS(userId) });
    }

    async myOverview(req: Request, res: Response): Promise<Response> {
        const userId = requireRole(req, "student");
        return res.json({ success: true, data: await projectSRSService.getMyOverview(userId) });
    }

    async mentorQueue(req: Request, res: Response): Promise<Response> {
        const mentorId = requireRole(req, "teacher");
        return res.json({ success: true, data: await projectSRSService.getMentorQueue(mentorId) });
    }

    async mentorReview(req: Request, res: Response): Promise<Response> {
        const mentorId = requireRole(req, "teacher");
        return res.json({
            success: true,
            message: "Mentor review submitted",
            data: await projectSRSService.mentorReview(String(req.params.srsId), mentorId, req.body ?? {}),
        });
    }

    async labQueue(req: Request, res: Response): Promise<Response> {
        const labFacultyId = await requireLabFaculty(req);
        return res.json({
            success: true,
            data: await projectSRSService.getLabQueue(labFacultyId, req.user?.role),
        });
    }

    async labReview(req: Request, res: Response): Promise<Response> {
        const labFacultyId = await requireLabFaculty(req);
        return res.json({
            success: true,
            message: "Lab faculty review submitted",
            data: await projectSRSService.labReview(String(req.params.srsId), labFacultyId, req.body ?? {}, req.user?.role),
        });
    }

    async adminAll(req: Request, res: Response): Promise<Response> {
        requireRole(req, "admin");
        const { status, page, limit } = req.query;
        const filter: { status?: string; page?: number; limit?: number } = {};
        if (typeof status === "string" && status) filter.status = status;
        if (page !== undefined) filter.page = Number(page);
        if (limit !== undefined) filter.limit = Number(limit);
        const result = await projectSRSService.getAdminAll(filter);
        return res.json({ success: true, data: result.data, pagination: result.pagination });
    }

    async adminSummary(req: Request, res: Response): Promise<Response> {
        requireRole(req, "admin");
        return res.json({ success: true, data: await projectSRSService.getAdminSummary() });
    }

    async byId(req: Request, res: Response): Promise<Response> {
        const userId = authenticatedUser(req);
        return res.json({
            success: true,
            data: await projectSRSService.getById(String(req.params.srsId), userId, req.user?.role),
        });
    }
}

export = new ProjectSRSController();
