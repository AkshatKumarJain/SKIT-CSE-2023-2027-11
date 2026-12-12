import express from "express";
import type { RequestHandler } from "express";
import { authMiddleware } from "../../config/auth";
import projectPPTController from "./projectPPT.controller";
import { uploadPPTFile } from "./projectPPT.upload";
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
router.post("/submit", requireAuth, studentOnly, uploadPPTFile, projectPPTController.submitOrRevise);

// Team leader + members (read-only).
router.get("/my", requireAuth, projectPPTController.myPPTs);
router.get("/my/overview", requireAuth, projectPPTController.myOverview);

router.get("/mentor", requireAuth, projectPPTController.mentorQueue);
router.patch("/:pptId/mentor-review", requireAuth, projectPPTController.mentorReview);

router.get("/coordinator", requireAuth, projectPPTController.coordinatorQueue);
router.patch("/:pptId/coordinator-review", requireAuth, projectPPTController.coordinatorReview);

// Admin: full access to every team's PPTs, versions and review history.
router.get("/admin/summary", requireAuth, projectPPTController.adminSummary);
router.get("/admin/all", requireAuth, projectPPTController.adminAll);
router.get("/admin/approved", requireAuth, projectPPTController.adminApproved);

router.get("/:pptId", requireAuth, projectPPTController.byId);

export default router;
