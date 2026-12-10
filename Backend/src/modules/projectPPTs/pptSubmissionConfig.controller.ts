import { Request, Response } from "express";
import pptSubmissionConfigService from "./pptSubmissionConfig.service";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";

const requireAdmin = (req: Request): string => {
    const userId = req.user?.userId;
    if (!userId)
        throw new AppError("Authentication information is required", 401, ERROR_CODES.UNAUTHORIZED);
    if (req.user?.role !== "admin")
        throw new AppError("Only admin can manage PPT submission settings", 403, ERROR_CODES.FORBIDDEN);
    return userId;
};

class PPTSubmissionConfigController {
    // Any authenticated user may read the rules (students need deadline, format, sample).
    async getCurrent(req: Request, res: Response): Promise<Response> {
        if (!req.user?.userId)
            throw new AppError("Authentication information is required", 401, ERROR_CODES.UNAUTHORIZED);
        return res.json({ success: true, data: await pptSubmissionConfigService.getCurrent() });
    }

    async upsert(req: Request, res: Response): Promise<Response> {
        const adminId = requireAdmin(req);
        return res.json({
            success: true,
            message: "PPT submission configuration saved",
            data: await pptSubmissionConfigService.upsert(adminId, req.body ?? {}),
        });
    }

    async setStatus(req: Request, res: Response): Promise<Response> {
        const adminId = requireAdmin(req);
        return res.json({
            success: true,
            message: "PPT submission status updated",
            data: await pptSubmissionConfigService.setStatus(adminId, req.body?.status),
        });
    }

    async uploadSample(req: Request, res: Response): Promise<Response> {
        const adminId = requireAdmin(req);
        return res.status(201).json({
            success: true,
            message: "Sample PPT format uploaded",
            data: await pptSubmissionConfigService.uploadSample(adminId, req.file),
        });
    }

    async deleteSample(req: Request, res: Response): Promise<Response> {
        const adminId = requireAdmin(req);
        return res.json({
            success: true,
            message: "Sample PPT format removed",
            data: await pptSubmissionConfigService.deleteSample(adminId),
        });
    }
}

export = new PPTSubmissionConfigController();
