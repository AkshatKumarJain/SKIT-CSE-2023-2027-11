import express from "express";
import type { RequestHandler } from "express";
import { authMiddleware } from "../../config/auth";
import labFacultyController from "./labFaculty.controller";

const requireAuth = authMiddleware({ required: true }) as RequestHandler;
const router = express.Router();

// Teacher (mentor / lab faculty) - their own roles, sections and students
router.get("/me", requireAuth, labFacultyController.myRoles);
router.get("/me/sections", requireAuth, labFacultyController.mySections);
router.get("/me/sections/students", requireAuth, labFacultyController.sectionStudents);

// Admin - manage who is lab faculty of which section
router.get("/admin/teachers", requireAuth, labFacultyController.listTeachers);
router.patch("/admin/teachers/:teacherId/roles", requireAuth, labFacultyController.updateTeacherRoles);
router.get("/admin/classes", requireAuth, labFacultyController.listClasses);
router.get("/admin/assignments", requireAuth, labFacultyController.listAssignments);
router.post("/admin/assignments", requireAuth, labFacultyController.assignTeacher);
router.delete("/admin/assignments/:assignmentId", requireAuth, labFacultyController.removeAssignment);

export default router;
