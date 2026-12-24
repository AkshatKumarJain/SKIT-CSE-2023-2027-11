import express from "express";
import type { RequestHandler } from "express";
import { authMiddleware } from "../../config/auth";
import projectTrackingController from "./projectTracking.controller";

const requireAuth = authMiddleware({ required: true }) as RequestHandler;
const router = express.Router();

router.get("/my", requireAuth, projectTrackingController.myProjects);
router.get("/applications/:applicationId", requireAuth, projectTrackingController.applicationProgress);

export default router;
