import express from "express";
import "dotenv/config";
import cors from "cors";

import { connectDB } from "./config/db";
import { errorHandler } from "./middlewares/errorHandler";
import userRouter from "./modules/users/user.route";
import userModel from "./modules/users/user.model";
import studentRouter from "./modules/students/student.route";
import teacherRouter from "./modules/teachers/teacher.route";
import projectRoute from "./modules/projects/project.route";
import projectApplicationRoute from "./modules/projectApplications/projectApplication.route";
import projectSelectionRoute from "./modules/projectSelections/projectSelection.route";
import facultyProjectRoute from "./modules/facultyProjects/facultyProject.route";
import projectPPTRoute from "./modules/projectPPTs/projectPPT.route";
import pptSubmissionConfigRoute from "./modules/projectPPTs/pptSubmissionConfig.route";
import labFacultyRoute from "./modules/labFaculty/labFaculty.route";
import projectSRSRoute from "./modules/projectSRS/projectSRS.route";
import srsSubmissionConfigRoute from "./modules/projectSRS/srsSubmissionConfig.route";
import projectTrackingRoute from "./modules/projectTracking/projectTracking.route";


import notificationRouter from "./modules/notifications/notification.route"

import teamRoute from "./modules/teams/team.route";
import teamRequestRoute from "./modules/teamRequests/teamRequest.route";

import { connectRedis, disconnectRedis } from "./config/redis";
import { loadAuth } from "./config/auth";

const app = express();

const PORT = Number(process.env.PORT || 8000);
const frontendOrigin = new URL(process.env.FRONTEND_URL || "http://localhost:5173").origin;

app.use(
    cors({
        origin: frontendOrigin,
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: ["Content-type", "Authorization", "ngrok-skip-browser-warning"],
        credentials: true
    })
);

// app.use(cors());

app.use(express.json());

app.get("/health", (req, res) => {
    res.json({
        message: "Server is running",
    });
});

app.use("/api/notification", notificationRouter);
app.use("/api/user/", userRouter);
app.use("/api/projects/", projectRoute);
app.use("/api/project-applications/", projectApplicationRoute);
app.use("/api/project-selection/", projectSelectionRoute);
app.use("/api/faculty-projects/", facultyProjectRoute);
app.use("/api/project-ppts/", projectPPTRoute);
app.use("/api/ppt-submission-config/", pptSubmissionConfigRoute);
app.use("/api/lab-faculty/", labFacultyRoute);
app.use("/api/project-srs/", projectSRSRoute);
app.use("/api/srs-submission-config/", srsSubmissionConfigRoute);
app.use("/api/project-tracking/", projectTrackingRoute);

app.use("/api/student/", studentRouter);
app.use("/api/teacher/", teacherRouter);

app.use("/api/teams/", teamRoute);
app.use("/api/team-requests/", teamRequestRoute);
app.use(errorHandler);

const startServer = async () => {
    try {
        await connectDB();
        await userModel.init();
        await connectRedis();
        await loadAuth();

        app.listen(PORT, "0.0.0.0", () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (error) {
        console.error("Failed to start server:", error);
        process.exit(1);
    }
};

startServer();

process.on("SIGINT", async () => {
    await disconnectRedis();
    process.exit(0);
});
