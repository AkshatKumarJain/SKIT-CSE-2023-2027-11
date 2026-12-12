import express, { type RequestHandler } from "express";
import { authMiddleware, authorizeRole } from "../../config/auth";
import studentController from "./student.controller";

const requireAuth = authMiddleware({ required: true }) as RequestHandler;

const router = express.Router();

router.get("/me", requireAuth, authorizeRole("student"), studentController.getStudentProfile);
router.patch("/me/section", requireAuth, authorizeRole("student"), studentController.setMySection);

export default router;
