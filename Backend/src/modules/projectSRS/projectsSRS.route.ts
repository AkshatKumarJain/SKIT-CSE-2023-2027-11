import express from "express";
import type { RequestHandler } from "express";
import { authMiddleware } from "../../config/auth";
import projectSRSController from "./projectSRS.controller";
import { uploadSRSFile } from "./projectSRS.upload";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";

const requireAuth = authMiddleware({ required: true }) as RequestHandler;
const router = express.Router();

// Reject anyone who is not a student BEFORE multer writes the upload to disk.
const studentOnly: RequestHandler = (req, _res, next) => {
    if (!req.user?.userId)
        return next(new AppError("Authentication information is required", 401, ERROR_CODES.UNAUTHORIZED));
    if (req.user.role !== "student")
        return next(new AppError("Only student users can perform this action", 403, ERROR_CODES.FORBIDDEN));
    next();
};

// Team leader upload (leader check + deadline/revision rules are enforced in the service).
router.post("/submit", requireAuth, studentOnly, uploadSRSFile, projectSRSController.submitOrRevise);

// Team leader + members (read-only).
router.get("/my", requireAuth, projectSRSController.mySRS);
router.get("/my/overview", requireAuth, projectSRSController.myOverview);

// Step 1: the project mentor reviews the SRS.
router.get("/mentor", requireAuth, projectSRSController.mentorQueue);
router.patch("/:srsId/mentor-review", requireAuth, projectSRSController.mentorReview);

// Step 2: the lab faculty of the team's section reviews it.
router.get("/lab", requireAuth, projectSRSController.labQueue);
router.patch("/:srsId/lab-review", requireAuth, projectSRSController.labReview);

// Admin: every team's SRS, versions and review history.
router.get("/admin/summary", requireAuth, projectSRSController.adminSummary);
router.get("/admin/all", requireAuth, projectSRSController.adminAll);

router.get("/:srsId", requireAuth, projectSRSController.byId);

export default router;
