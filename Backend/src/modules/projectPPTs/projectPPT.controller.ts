import { Request, Response } from "express";
import projectPPTService from "./projectPPT.service";
import { isLabCoordinator } from "./projectPPT.access";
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

// Lab Coordinator = teacher whose profile has isLabFaculty = true.
const requireCoordinator = async (req: Request) => {
    const userId = authenticatedUser(req);
    if (!(await isLabCoordinator(userId, req.user?.role)))
        throw new AppError("Only the Lab Coordinator can perform this action", 403, ERROR_CODES.FORBIDDEN);
    return userId;
};

class ProjectPPTController {
    async submitOrRevise(req: Request, res: Response): Promise<Response> {
        const userId = requireRole(req, "student");
        return res.status(201).json({
            success: true,
            message: "PPT uploaded successfully and sent for mentor review",
            data: await projectPPTService.submitOrRevise(userId, req.body, req.file),
        });
    }

    // Team leader and team members (read-only).
    async myPPTs(req: Request, res: Response): Promise<Response> {
        const userId = requireRole(req, "student");
        return res.json({ success: true, data: await projectPPTService.getMyPPTs(userId) });
    }

    async myOverview(req: Request, res: Response): Promise<Response> {
        const userId = requireRole(req, "student");
        return res.json({ success: true, data: await projectPPTService.getMyOverview(userId) });
    }

    async mentorQueue(req: Request, res: Response): Promise<Response> {
        const mentorId = requireRole(req, "teacher");
        return res.json({ success: true, data: await projectPPTService.getMentorQueue(mentorId) });
    }

    async mentorReview(req: Request, res: Response): Promise<Response> {
        const mentorId = requireRole(req, "teacher");
        return res.json({
            success: true,
            message: "Mentor review submitted",
            data: await projectPPTService.mentorReview(String(req.params.pptId), mentorId, req.body ?? {}),
        });
    }

    async coordinatorQueue(req: Request, res: Response): Promise<Response> {
        await requireCoordinator(req);
        return res.json({ success: true, data: await projectPPTService.getCoordinatorQueue() });
    }

    async coordinatorReview(req: Request, res: Response): Promise<Response> {
        const coordinatorId = await requireCoordinator(req);
        return res.json({
            success: true,
            message: "Coordinator review submitted",
            data: await projectPPTService.coordinatorReview(String(req.params.pptId), coordinatorId, req.body ?? {}),
        });
    }

    async adminAll(req: Request, res: Response): Promise<Response> {
        requireRole(req, "admin");
        const { status, page, limit } = req.query;
        const filter: { status?: string; page?: number; limit?: number } = {};
        if (typeof status === "string" && status) filter.status = status;
        if (page !== undefined) filter.page = Number(page);
        if (limit !== undefined) filter.limit = Number(limit);
        const result = await projectPPTService.getAdminAll(filter);
        return res.json({ success: true, data: result.data, pagination: result.pagination });
    }

    async adminSummary(req: Request, res: Response): Promise<Response> {
        requireRole(req, "admin");
        return res.json({ success: true, data: await projectPPTService.getAdminSummary() });
    }

    async adminApproved(req: Request, res: Response): Promise<Response> {
        requireRole(req, "admin");
        return res.json({ success: true, data: await projectPPTService.getAdminApprovedPPTs() });
    }

    async byId(req: Request, res: Response): Promise<Response> {
        const userId = authenticatedUser(req);
        return res.json({
            success: true,
            data: await projectPPTService.getById(String(req.params.pptId), userId, req.user?.role),
        });
    }
}

export = new ProjectPPTController();
