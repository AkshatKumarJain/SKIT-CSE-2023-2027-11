import express from "express";
import type { RequestHandler } from "express";
import { authMiddleware } from "../../config/auth";
import pptSubmissionConfigController from "./pptSubmissionConfig.controller";
import { uploadSamplePPTFile } from "./projectPPT.upload";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";

const requireAuth = authMiddleware({ required: true }) as RequestHandler;
const router = express.Router();

// Reject non-admins BEFORE multer writes anything to disk.
const adminOnly: RequestHandler = (req, _res, next) => {
    if (!req.user?.userId)
        return next(new AppError("Authentication information is required", 401, ERROR_CODES.UNAUTHORIZED));
    if (req.user.role !== "admin")
        return next(new AppError("Only admin can manage PPT submission settings", 403, ERROR_CODES.FORBIDDEN));
    next();
};

router.get("/", requireAuth, pptSubmissionConfigController.getCurrent);
router.put("/", requireAuth, pptSubmissionConfigController.upsert);
router.patch("/status", requireAuth, pptSubmissionConfigController.setStatus);
router.post("/sample", requireAuth, adminOnly, uploadSamplePPTFile, pptSubmissionConfigController.uploadSample);
router.delete("/sample", requireAuth, pptSubmissionConfigController.deleteSample);

export default router;
