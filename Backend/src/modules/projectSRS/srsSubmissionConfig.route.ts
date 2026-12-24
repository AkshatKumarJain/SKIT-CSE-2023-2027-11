import express from "express";
import type { RequestHandler } from "express";
import { authMiddleware } from "../../config/auth";
import srsSubmissionConfigController from "./srsSubmissionConfig.controller";
import { uploadSampleSRSFile } from "./projectSRS.upload";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";

const requireAuth = authMiddleware({ required: true }) as RequestHandler;
const router = express.Router();

// Reject non-admins BEFORE multer writes anything to disk.
const adminOnly: RequestHandler = (req, _res, next) => {
    if (!req.user?.userId)
        return next(new AppError("Authentication information is required", 401, ERROR_CODES.UNAUTHORIZED));
    if (req.user.role !== "admin")
        return next(new AppError("Only admin can manage SRS submission settings", 403, ERROR_CODES.FORBIDDEN));
    next();
};

router.get("/", requireAuth, srsSubmissionConfigController.getCurrent);
router.put("/", requireAuth, adminOnly, srsSubmissionConfigController.upsert);
router.patch("/status", requireAuth, adminOnly, srsSubmissionConfigController.setStatus);
router.post("/sample", requireAuth, adminOnly, uploadSampleSRSFile, srsSubmissionConfigController.uploadSample);
router.delete("/sample", requireAuth, adminOnly, srsSubmissionConfigController.deleteSample);

export default router;
