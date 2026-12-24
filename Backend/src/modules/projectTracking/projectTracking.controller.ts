import { Request, Response } from "express";
import projectTrackingService from "./projectTracking.service";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";

const authenticatedUser = (req: Request): string => {
    const userId = req.user?.userId;
    if (!userId)
        throw new AppError("Authentication information is required", 401, ERROR_CODES.UNAUTHORIZED);
    return userId;
};

class ProjectTrackingController {
    // Student dashboard: progress and updates of the team's project(s).
    async myProjects(req: Request, res: Response): Promise<Response> {
        const userId = authenticatedUser(req);
        if (req.user?.role !== "student")
            throw new AppError("Only student users can perform this action", 403, ERROR_CODES.FORBIDDEN);
        return res.json({ success: true, data: await projectTrackingService.getMyProjects(userId) });
    }

    // Mentor / lab faculty / admin / team member opening one project.
    async applicationProgress(req: Request, res: Response): Promise<Response> {
        const userId = authenticatedUser(req);
        return res.json({
            success: true,
            data: await projectTrackingService.getApplicationProgress(
                String(req.params.applicationId),
                userId,
                req.user?.role,
            ),
        });
    }
}

export = new ProjectTrackingController();
