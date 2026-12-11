import express from "express";
import userController from "./user.controller";
import { authMiddleware, authorizeRole } from "../../config/auth";
import type { RequestHandler } from "express";
import { upload } from "../../middlewares/multer";

const requireAuth = authMiddleware({ required: true }) as RequestHandler;
const requireAdmin = authorizeRole("admin");

const router = express.Router();

router.post("/register", userController.createUser);
router.post("/register-admin", userController.registerAdmin);
router.get("/admin/me", requireAuth, requireAdmin, userController.getAdminProfile);
router.get("/admin/overview", requireAuth, requireAdmin, userController.getAdminOverview);
router.post("/login", userController.login);
router.post("/logout", requireAuth, userController.logout);
router.post("/refresh", userController.refresh);
router.post("/forgot-password", userController.forgotPassword);
router.post("/reset-password", userController.resetPassword);
router.put("/updateProfile", requireAuth, upload.single("file"), userController.updateUserProfile);
router.patch("/change-password", requireAuth, userController.changePassword);

export default router;
