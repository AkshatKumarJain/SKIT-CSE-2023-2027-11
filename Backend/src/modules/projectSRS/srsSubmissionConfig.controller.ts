import { Request, Response } from "express";
import srsSubmissionConfigService from "./srsSubmissionConfig.service";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";

const requireAdmin = (req: Request): string => {
    const userId = req.user?.userId;
    if (!userId)
        throw new AppError("Authentication information is required", 401, ERROR_CODES.UNAUTHORIZED);
    if (req.user?.role !== "admin")
        throw new AppError("Only admin can manage SRS submission settings", 403, ERROR_CODES.FORBIDDEN);
    return userId;
};

class SRSSubmissionConfigController {
    // Any authenticated user may read the rules (students need deadline, format, sample).
    async getCurrent(req: Request, res: Response): Promise<Response> {
        if (!req.user?.userId)
            throw new AppError("Authentication information is required", 401, ERROR_CODES.UNAUTHORIZED);
        return res.json({ success: true, data: await srsSubmissionConfigService.getCurrent() });
    }

    async upsert(req: Request, res: Response): Promise<Response> {
        const adminId = requireAdmin(req);
        return res.json({
            success: true,
            message: "SRS submission configuration saved",
            data: await srsSubmissionConfigService.upsert(adminId, req.body ?? {}),
        });
    }

    async setStatus(req: Request, res: Response): Promise<Response> {
        const adminId = requireAdmin(req);
        return res.json({
            success: true,
            message: "SRS submission status updated",
            data: await srsSubmissionConfigService.setStatus(adminId, req.body?.status),
        });
    }

    async uploadSample(req: Request, res: Response): Promise<Response> {
        const adminId = requireAdmin(req);
        return res.status(201).json({
            success: true,
            message: "Sample SRS format uploaded",
            data: await srsSubmissionConfigService.uploadSample(adminId, req.file),
        });
    }

    async deleteSample(req: Request, res: Response): Promise<Response> {
        const adminId = requireAdmin(req);
        return res.json({
            success: true,
            message: "Sample SRS format removed",
            data: await srsSubmissionConfigService.deleteSample(adminId),
        });
    }
}

export = new SRSSubmissionConfigController();
