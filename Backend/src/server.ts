import dns from "node:dns";

dns.setServers(["8.8.8.8", "8.8.4.4"]);
dns.setDefaultResultOrder("ipv4first");
import express from "express";
import "dotenv/config";
import cors from "cors";

import { connectDB } from "./config/db";
import { errorHandler } from "./middlewares/errorHandler";
import userRouter from "./modules/users/user.route";
import studentRouter from "./modules/students/student.route";
import teacherRouter from "./modules/teachers/teacher.route";
import projectRoute from "./modules/projects/project.route";
import projectApplicationRoute from "./modules/projectApplications/projectApplication.route";
import projectSelectionRoute from "./modules/projectSelections/projectSelection.route";
import facultyProjectRoute from "./modules/facultyProjects/facultyProject.route";
import projectPPTRoute from "./modules/projectPPTs/projectPPT.route";
import pptSubmissionConfigRoute from "./modules/projectPPTs/pptSubmissionConfig.route";


import notificationRouter from "./modules/notifications/notification.route"

import teamRoute from "./modules/teams/team.route";
import teamRequestRoute from "./modules/teamRequests/teamRequest.route";

import { connectRedis, disconnectRedis } from "./config/redis";
import { loadAuth } from "./config/auth";

const app = express();

const PORT = process.env.PORT || 8000;

app.use(
    cors({
        origin: process.env.FRONTEND_URL || "http://localhost:5173",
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

app.use("/api/student/", studentRouter);
app.use("/api/teacher/", teacherRouter);

app.use("/api/teams/", teamRoute);
app.use("/api/team-requests/", teamRequestRoute);
app.use("/api/student/", studentRouter);
app.use("/api/teacher/", teacherRouter);

app.use(errorHandler);

const startServer = async () => {
    try {
        await connectDB();
        await connectRedis();
        await loadAuth();

        app.listen(PORT, () => {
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
