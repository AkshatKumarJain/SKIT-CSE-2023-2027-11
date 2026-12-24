import mongoose from "mongoose";
import projectApplicationModel from "../projectApplications/projectApplication.model";
import projectSRSModel from "../projectSRS/projectSRS.model";
import projectPPTModel from "../projectPPTs/projectPPT.model";
import srsSubmissionConfigService from "../projectSRS/srsSubmissionConfig.service";
import { ACTIVE_APPLICATION_STATUSES } from "../projectApplications/projectApplication.type";
import { canCoordinateStudent, getUserTeamIds, isLabCoordinator } from "../projectPPTs/projectPPT.access";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";
import {
    applicationEvents,
    buildTimeline,
    describePPT,
    describeSRS,
    pptEvents,
    srsEvents,
} from "./projectTracking.timeline";

const fail = (message: string, status: number, code: string): never => {
    throw new AppError(message, status, code);
};

const idOf = (value: any): string => String(value?._id ?? value ?? "");

const reviewerPaths = (prefix: string, reviews: string[]) => [
    { path: `${prefix}.uploadedBy`, select: "name email" },
    ...reviews.map((review) => ({ path: `${prefix}.${review}.reviewerId`, select: "name email" })),
];

class ProjectTrackingService {
    /** One project's progress: where each stage stands, what happens next, and the full timeline. */
    private async build(application: any, srsConfig: any) {
        const [srs, ppt] = await Promise.all([
            projectSRSModel
                .findOne({ applicationId: application._id })
                .populate(reviewerPaths("versions", ["mentorReview", "labReview"]) as any)
                .lean(),
            projectPPTModel
                .findOne({ applicationId: application._id })
                .populate(reviewerPaths("versions", ["mentorReview", "coordinatorReview"]) as any)
                .lean(),
        ]);

        const project = application.projectId || application.projectDetails || {};
        const team = application.teamId || {};
        const isApproved = application.status === "APPROVED";

        return {
            applicationId: application._id,
            source: application.source,
            project: {
                projectId: application.projectId?._id ?? null,
                title: project.title || "Untitled project",
                domain: project.domain || "",
                description: project.description || "",
                technologies: project.technologies || [],
                sdgGoals: project.sdgGoals || [],
            },
            mentor: application.mentorId
                ? { name: application.mentorId.name, email: application.mentorId.email }
                : null,
            team: {
                teamId: team._id ?? null,
                leader: team.leaderId ? { name: team.leaderId.name, email: team.leaderId.email } : null,
                members: (team.memberIds || []).map((member: any) => ({ name: member.name, email: member.email })),
            },
            application: {
                status: application.status,
                submittedAt: application.submittedAt ?? null,
                approvedAt: application.approvedAt ?? null,
            },
            // SRS and PPT only start after the project has been finally approved.
            stages: {
                // SRS opens for a team only after its PPT is approved.
                srs: isApproved ? describeSRS(srs, srsConfig, (ppt as any)?.status === "APPROVED") : null,
                ppt: isApproved ? describePPT(ppt) : null,
            },
            timeline: buildTimeline([applicationEvents(application), srsEvents(srs), pptEvents(ppt)]),
        };
    }

    private applicationQuery(filter: Record<string, unknown>) {
        return projectApplicationModel
            .find(filter)
            .populate("projectId", "title domain description technologies sdgGoals")
            .populate("mentorId", "name email")
            .populate({
                path: "teamId",
                populate: [
                    { path: "leaderId", select: "name email" },
                    { path: "memberIds", select: "name email" },
                ],
            })
            .populate("approvalHistory.approvedBy", "name email")
            .sort({ createdAt: -1 })
            .lean();
    }

    /** Student dashboard: every live project of the student's team(s). */
    async getMyProjects(userId: string) {
        const teamIds = await getUserTeamIds(userId);
        if (teamIds.length === 0) return [];

        const [applications, srsConfig] = await Promise.all([
            this.applicationQuery({ teamId: { $in: teamIds }, status: { $in: ACTIVE_APPLICATION_STATUSES } }),
            srsSubmissionConfigService.getCurrent(),
        ]);
        return Promise.all(applications.map((application: any) => this.build(application, srsConfig)));
    }

    /** Single project: team members, the mentor, the section's lab faculty and admins may view it. */
    async getApplicationProgress(applicationId: string, userId: string, role?: string) {
        if (!mongoose.isValidObjectId(applicationId))
            return fail("Invalid application id", 400, ERROR_CODES.VALIDATION_ERROR);

        const [application] = await this.applicationQuery({ _id: applicationId });
        if (!application) return fail("Project application not found", 404, ERROR_CODES.NOT_FOUND);

        const team: any = application.teamId;
        const isTeamMember =
            idOf(team?.leaderId) === userId || (team?.memberIds ?? []).some((member: any) => idOf(member) === userId);
        const isMentor = idOf(application.mentorId) === userId;
        const isAdmin = role === "admin";
        const isLabFaculty =
            !isAdmin && !isTeamMember && !isMentor && (await isLabCoordinator(userId, role))
                ? await canCoordinateStudent(userId, idOf(application.studentId), role)
                : false;

        if (!isTeamMember && !isMentor && !isAdmin && !isLabFaculty)
            return fail("You are not allowed to view this project", 403, ERROR_CODES.FORBIDDEN);

        const progress = await this.build(application, await srsSubmissionConfigService.getCurrent());
        const viewerRole = isAdmin ? "ADMIN" : isMentor ? "MENTOR" : isLabFaculty ? "LAB_FACULTY" : "TEAM";
        return { ...progress, viewerRole };
    }
}

export = new ProjectTrackingService();
