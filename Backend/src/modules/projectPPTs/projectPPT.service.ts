import mongoose from "mongoose";
import fs from "fs";
import projectPPTModel from "./projectPPT.model";
import projectApplicationModel from "../projectApplications/projectApplication.model";
import projectModel from "../projects/project.model";
import teamModel from "../teams/team.model";
import pptSubmissionConfigService from "./pptSubmissionConfig.service";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";
import {
    PROJECT_PPT_STATUSES,
    type IProjectPPTVersion,
    type ProjectPPTStatus,
} from "./projectPPT.type";
import {
    deletePPTFromCloudinary,
    getSignedPPTUrl,
    uploadPPTToCloudinary,
} from "./projectPPT.cloudinary";
import { validatePPTFile } from "./projectPPT.fileValidation";
import { evaluateUploadPermission } from "./projectPPT.rules";
import { getUserTeamIds, isLabCoordinator } from "./projectPPT.access";
import { PPT_ALLOWED_FORMATS, PPT_DEFAULT_MAX_FILE_SIZE_MB } from "./pptSubmissionConfig.type";
import type { Express } from "express";

type UploadInput = { applicationId?: string };

type ReviewInput = {
    approved?: boolean;
    comment?: string;
    rejectionReason?: string;
    // Optional: the version the reviewer was looking at. Rejected as stale if it is no longer current.
    versionNumber?: number;
};

const fail: (message: string, status: number, code: string) => never = (message, status, code) => {
    throw new AppError(message, status, code);
};

const idOf = (value: any): string => String(value?._id ?? value ?? "");

class ProjectPPTService {
    // ---------- presentation helpers ----------

    private latestVersion(ppt: any): any {
        const version = ppt.versions.find(
            (item: any) => item.versionNumber === ppt.latestVersionNumber,
        );
        if (!version) fail("Latest PPT version was not found", 500, ERROR_CODES.INTERNAL_SERVER_ERROR);
        return version;
    }

    private presentOne(doc: any): any {
        const obj = typeof doc.toObject === "function" ? doc.toObject() : doc;
        const current = obj.latestVersionNumber;
        obj.versions = (obj.versions || []).map((v: any) => ({
            ...v,
            // The stored URL is not publicly readable; always return a signed URL.
            fileUrl: getSignedPPTUrl(v.cloudinaryPublicId),
            isCurrent: v.versionNumber === current,
        }));
        obj.currentVersion = obj.versions.find((v: any) => v.isCurrent) ?? null;
        // Flat, chronological review history across all versions and both stages.
        const history: any[] = [];
        for (const v of obj.versions) {
            for (const [stage, review] of [["MENTOR", v.mentorReview], ["COORDINATOR", v.coordinatorReview]] as const) {
                if (review && review.decision && review.decision !== "PENDING") {
                    history.push({
                        versionNumber: v.versionNumber,
                        stage,
                        decision: review.decision,
                        comment: review.comment ?? "",
                        reviewer: review.reviewerId ?? null,
                        reviewedAt: review.reviewedAt ?? null,
                    });
                }
            }
        }
        history.sort((a, b) => new Date(a.reviewedAt).getTime() - new Date(b.reviewedAt).getTime());
        obj.reviewHistory = history;
        return obj;
    }

    private present(result: any): any {
        if (!result) return result;
        return Array.isArray(result) ? result.map((d) => this.presentOne(d)) : this.presentOne(result);
    }

    private populate(query: any) {
        return query
            .populate("applicationId")
            .populate("projectId")
            .populate("studentId", "name email phoneNo department")
            .populate("mentorId", "name email phoneNo department")
            .populate({
                path: "teamId",
                populate: [
                    { path: "leaderId", select: "name email phoneNo department" },
                    { path: "memberIds", select: "name email phoneNo department" },
                ],
            })
            .populate("versions.uploadedBy", "name email")
            .populate("versions.mentorReview.reviewerId", "name email")
            .populate("versions.coordinatorReview.reviewerId", "name email");
    }

    private async signed(query: any) {
        return this.present(await this.populate(query));
    }

    // ---------- team leader: upload ----------

    async submitOrRevise(userId: string, data: UploadInput, uploadedFile?: Express.Multer.File) {
        try {
            if (!mongoose.isValidObjectId(userId))
                fail("Invalid authenticated user id", 401, ERROR_CODES.UNAUTHORIZED);
            if (!mongoose.isValidObjectId(data?.applicationId))
                fail("Valid applicationId is required", 400, ERROR_CODES.VALIDATION_ERROR);
            if (!uploadedFile)
                fail("PPT file is required in the 'ppt' form-data field", 400, ERROR_CODES.VALIDATION_ERROR);
            const upload = uploadedFile!;

            const application = await projectApplicationModel.findById(data.applicationId);
            if (!application) return fail("Project application not found", 404, ERROR_CODES.NOT_FOUND);
            const team = await teamModel.findById(application.teamId);
            if (!team) return fail("Team not found for this application", 404, ERROR_CODES.NOT_FOUND);

            // Backend-enforced: only the authenticated team leader (who owns the application) may upload.
            const isLeader =
                team.leaderId.toString() === userId && application.studentId.toString() === userId;
            const isMember = team.memberIds.some((id) => id.toString() === userId);
            if (!isLeader)
                fail(
                    isMember
                        ? "Team members have read-only access. Only the team leader can upload the PPT"
                        : "Only the team leader who submitted the application can upload its PPT",
                    403,
                    ERROR_CODES.FORBIDDEN,
                );
            if (application.status !== "APPROVED")
                fail("PPT can be submitted only after final admin approval of the project proposal", 409, ERROR_CODES.VALIDATION_ERROR);
            if (!application.projectId || !application.mentorId)
                fail("Approved application is missing project or mentor information", 409, ERROR_CODES.VALIDATION_ERROR);

            const [existing, config] = await Promise.all([
                projectPPTModel.findOne({ applicationId: application._id }),
                pptSubmissionConfigService.getRaw(),
            ]);

            // Same rule function that powers the "can I upload?" flag in responses.
            const permission = evaluateUploadPermission({ config, ppt: existing, isLeader });
            if (!permission.canUpload)
                fail(permission.reason ?? "Upload is not allowed", permission.httpStatus, ERROR_CODES.VALIDATION_ERROR);

            const file = validatePPTFile(upload, {
                allowedFormats: config?.allowedFormats ?? PPT_ALLOWED_FORMATS,
                maxFileSizeMB: config?.maxFileSizeMB ?? PPT_DEFAULT_MAX_FILE_SIZE_MB,
            });

            const cloudFile = await uploadPPTToCloudinary(upload.path, file.fileName);
            const newVersion = (versionNumber: number): IProjectPPTVersion => ({
                versionNumber,
                ...file,
                fileUrl: cloudFile.secureUrl,
                cloudinaryPublicId: cloudFile.publicId,
                uploadedBy: new mongoose.Types.ObjectId(userId),
                uploadedAt: new Date(),
                mentorReview: { decision: "PENDING" },
                coordinatorReview: { decision: "PENDING" },
            });

            try {
                if (!existing) {
                    try {
                        const created = await projectPPTModel.create({
                            applicationId: application._id,
                            projectId: application.projectId,
                            teamId: application.teamId,
                            studentId: application.studentId,
                            mentorId: application.mentorId,
                            status: "PENDING_MENTOR_REVIEW",
                            latestVersionNumber: 1,
                            versions: [newVersion(1)],
                        });
                        return await this.signed(projectPPTModel.findById(created._id));
                    } catch (error: any) {
                        if (error?.code === 11000)
                            fail("A PPT has already been submitted for this application", 409, ERROR_CODES.VALIDATION_ERROR);
                        throw error;
                    }
                }

                // Revision: atomic against double-submits; the new upload becomes the current version
                // and restarts mentor review. Older versions are never modified.
                const nextVersion = existing.latestVersionNumber + 1;
                const updated = await projectPPTModel.findOneAndUpdate(
                    {
                        _id: existing._id,
                        status: "REVISION_REQUIRED",
                        latestVersionNumber: existing.latestVersionNumber,
                    },
                    {
                        $push: { versions: newVersion(nextVersion) },
                        $set: { status: "PENDING_MENTOR_REVIEW", latestVersionNumber: nextVersion },
                    } as any,
                    { new: true },
                );
                if (!updated)
                    fail("The PPT changed while uploading. Refresh and try again", 409, ERROR_CODES.VALIDATION_ERROR);
                return await this.signed(projectPPTModel.findById(existing._id));
            } catch (error) {
                try { await deletePPTFromCloudinary(cloudFile.publicId); } catch (cleanupError) {
                    console.error("Failed to clean up orphaned PPT in Cloudinary:", cleanupError);
                }
                throw error;
            }
        } finally {
            // Safety net: the temp file is removed on every path (validation failures included).
            if (uploadedFile?.path && fs.existsSync(uploadedFile.path)) {
                try { fs.unlinkSync(uploadedFile.path); }
                catch (cleanupError) { console.error("Failed to remove temporary PPT file:", cleanupError); }
            }
        }
    }

    // ---------- team (leader + members): read ----------

    async getMyPPTs(userId: string) {
        const teamIds = await getUserTeamIds(userId);
        return this.signed(projectPPTModel.find({ teamId: { $in: teamIds } }).sort({ updatedAt: -1 }));
    }

    /**
     * Everything the student PPT page needs: submission rules (deadline, sample), and for each of the
     * team's approved projects the PPT (or null), plus whether THIS user may upload right now.
     */
    async getMyOverview(userId: string) {
        const teamIds = await getUserTeamIds(userId);
        const [config, applications, ppts] = await Promise.all([
            pptSubmissionConfigService.getRaw(),
            projectApplicationModel
                .find({ teamId: { $in: teamIds }, status: "APPROVED" })
                .populate("projectId")
                .populate("mentorId", "name email phoneNo department")
                .populate({
                    path: "teamId",
                    populate: [
                        { path: "leaderId", select: "name email phoneNo department" },
                        { path: "memberIds", select: "name email phoneNo department" },
                    ],
                })
                .sort({ approvedAt: -1 }),
            this.signed(projectPPTModel.find({ teamId: { $in: teamIds } }).sort({ updatedAt: -1 })) as Promise<any[]>,
        ]);

        const items = applications.map((application: any) => {
            const ppt = ppts.find((p: any) => idOf(p.applicationId) === idOf(application._id)) ?? null;
            const isLeader = idOf(application.teamId?.leaderId) === userId;
            const permission = evaluateUploadPermission({ config, ppt, isLeader });
            return {
                application,
                team: application.teamId,
                role: isLeader ? "LEADER" : "MEMBER",
                ppt,
                uploadPermission: {
                    canUpload: permission.canUpload,
                    mode: permission.mode,
                    reason: permission.reason,
                },
            };
        });

        return {
            config: pptSubmissionConfigService.present(config),
            items,
            // Earlier submissions whose application was closed by a coordinator rejection.
            pastSubmissions: ppts.filter((p: any) => p.status === "REJECTED_BY_COORDINATOR"),
        };
    }

    // ---------- mentor ----------

    async getMentorQueue(mentorId: string) {
        return this.signed(
            projectPPTModel.find({ mentorId, status: "PENDING_MENTOR_REVIEW" }).sort({ updatedAt: 1 }),
        );
    }

    async mentorReview(pptId: string, mentorId: string, input: ReviewInput) {
        if (!mongoose.isValidObjectId(pptId))
            fail("Invalid PPT id", 400, ERROR_CODES.VALIDATION_ERROR);
        if (input?.approved !== true && input?.approved !== false)
            fail("approved must be true or false", 400, ERROR_CODES.VALIDATION_ERROR);
        const approved = input.approved === true;

        const ppt = await projectPPTModel.findById(pptId);
        if (!ppt) return fail("PPT submission not found", 404, ERROR_CODES.NOT_FOUND);
        if (ppt.mentorId.toString() !== mentorId)
            fail("Only the assigned mentor can review this PPT", 403, ERROR_CODES.FORBIDDEN);
        if (ppt.status !== "PENDING_MENTOR_REVIEW")
            fail("PPT is not awaiting mentor review", 409, ERROR_CODES.VALIDATION_ERROR);
        this.assertCurrentVersion(ppt, input.versionNumber);

        const comment = (input.rejectionReason || input.comment || "").trim();
        if (!approved && !comment)
            fail("Mentor must provide remarks when requesting a revision", 400, ERROR_CODES.VALIDATION_ERROR);

        // Atomic: only the CURRENT version of a PPT still pending mentor review can be decided.
        const current = ppt.latestVersionNumber;
        const updated = await projectPPTModel.findOneAndUpdate(
            { _id: ppt._id, mentorId, status: "PENDING_MENTOR_REVIEW", latestVersionNumber: current },
            {
                $set: {
                    status: approved ? "PENDING_COORDINATOR_REVIEW" : "REVISION_REQUIRED",
                    "versions.$[v].mentorReview": {
                        decision: approved ? "APPROVED" : "REJECTED",
                        reviewerId: new mongoose.Types.ObjectId(mentorId),
                        comment,
                        reviewedAt: new Date(),
                    },
                },
            },
            { new: true, arrayFilters: [{ "v.versionNumber": current }] },
        );
        if (!updated)
            fail("This PPT was updated or already reviewed. Refresh and try again", 409, ERROR_CODES.VALIDATION_ERROR);
        return this.signed(projectPPTModel.findById(ppt._id));
    }

    // ---------- lab coordinator ----------

    async getCoordinatorQueue() {
        return this.signed(
            projectPPTModel.find({ status: "PENDING_COORDINATOR_REVIEW" }).sort({ updatedAt: 1 }),
        );
    }

    async coordinatorReview(pptId: string, coordinatorId: string, input: ReviewInput) {
        if (!mongoose.isValidObjectId(pptId))
            fail("Invalid PPT id", 400, ERROR_CODES.VALIDATION_ERROR);
        if (input?.approved !== true && input?.approved !== false)
            fail("approved must be true or false", 400, ERROR_CODES.VALIDATION_ERROR);
        const approved = input.approved === true;

        const session = await mongoose.startSession();
        let result: any;
        try {
            await session.withTransaction(async () => {
                const ppt = await projectPPTModel.findById(pptId).session(session);
                if (!ppt) return fail("PPT submission not found", 404, ERROR_CODES.NOT_FOUND);
                if (ppt.status !== "PENDING_COORDINATOR_REVIEW")
                    fail("PPT is not awaiting coordinator review", 409, ERROR_CODES.VALIDATION_ERROR);
                this.assertCurrentVersion(ppt, input.versionNumber);

                const version: any = this.latestVersion(ppt);
                if (version.mentorReview?.decision !== "APPROVED")
                    fail("The current PPT version must be approved by the mentor first", 409, ERROR_CODES.VALIDATION_ERROR);

                const comment = (input.rejectionReason || input.comment || "").trim();
                if (!approved && !comment)
                    fail("Coordinator must provide a rejection reason", 400, ERROR_CODES.VALIDATION_ERROR);

                const application = await projectApplicationModel.findById(ppt.applicationId).session(session);
                if (!application) return fail("Related project application not found", 404, ERROR_CODES.NOT_FOUND);
                if (application.status !== "APPROVED")
                    fail("Related project application is no longer approved", 409, ERROR_CODES.VALIDATION_ERROR);

                version.coordinatorReview = {
                    decision: approved ? "APPROVED" : "REJECTED",
                    reviewerId: new mongoose.Types.ObjectId(coordinatorId),
                    comment,
                    reviewedAt: new Date(),
                };

                // Admin final approval already moves the project to ALLOCATED in the existing flow, so both
                // RESERVED and ALLOCATED are accepted here.
                const inUse = { $in: ["RESERVED", "ALLOCATED"] as Array<"RESERVED" | "ALLOCATED"> };
                if (approved) {
                    const project = await projectModel.findOneAndUpdate(
                        { _id: ppt.projectId, visibilityStatus: inUse },
                        { $set: { visibilityStatus: "ALLOCATED" } },
                        { new: true, session },
                    );
                    if (!project)
                        fail("Project could not be marked as completely allocated", 409, ERROR_CODES.PROJECT_NOT_AVAILABLE);
                    ppt.status = "APPROVED";
                } else {
                    // Coordinator rejection closes this application; the team must select a new project.
                    application.status = "REJECTED";
                    application.rejectionReason = `PPT rejected by Lab Coordinator: ${comment}`;
                    await application.save({ session });

                    await projectModel.updateOne(
                        { _id: ppt.projectId, visibilityStatus: inUse },
                        { $set: { visibilityStatus: application.source === "OWN_IDEA" ? "HIDDEN" : "AVAILABLE" } },
                        { session },
                    );
                    ppt.status = "REJECTED_BY_COORDINATOR";
                }
                await ppt.save({ session });
                result = ppt._id;
            });
        } finally {
            await session.endSession();
        }
        return this.signed(projectPPTModel.findById(result));
    }

    /** A review must target the exact current version; reviews of older versions are stale. */
    private assertCurrentVersion(ppt: { latestVersionNumber: number }, versionNumber?: number) {
        if (versionNumber !== undefined && versionNumber !== null && Number(versionNumber) !== ppt.latestVersionNumber)
            fail(
                `Version ${versionNumber} is no longer current (current is version ${ppt.latestVersionNumber}). Only the current version can be reviewed`,
                409,
                ERROR_CODES.VALIDATION_ERROR,
            );
    }

    // ---------- admin ----------

    async getAdminAll(filter: { status?: string; page?: number; limit?: number }) {
        const query: Record<string, unknown> = {};
        if (filter.status) {
            if (!(PROJECT_PPT_STATUSES as readonly string[]).includes(filter.status))
                fail(`status must be one of: ${PROJECT_PPT_STATUSES.join(", ")}`, 400, ERROR_CODES.VALIDATION_ERROR);
            query.status = filter.status as ProjectPPTStatus;
        }
        const page = Math.max(1, Number(filter.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(filter.limit) || 50));
        const [data, total] = await Promise.all([
            this.signed(projectPPTModel.find(query).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit)),
            projectPPTModel.countDocuments(query),
        ]);
        return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
    }

    // Full history (all versions and reviews) of every finally approved PPT.
    async getAdminApprovedPPTs() {
        return this.signed(projectPPTModel.find({ status: "APPROVED" }).sort({ updatedAt: -1 }));
    }

    /** Dashboard: who has/hasn't submitted and where every submission stands. */
    async getAdminSummary() {
        const teamPopulate = {
            path: "teamId",
            populate: [
                { path: "leaderId", select: "name email" },
                { path: "memberIds", select: "name email" },
            ],
        };
        const [approvedApplications, ppts] = await Promise.all([
            projectApplicationModel
                .find({ status: "APPROVED" })
                .populate("projectId", "title domain")
                .populate("mentorId", "name email")
                .populate(teamPopulate)
                .lean(),
            projectPPTModel
                .find()
                .select("-versions")
                .populate("projectId", "title domain")
                .populate("mentorId", "name email")
                .populate(teamPopulate)
                .sort({ updatedAt: -1 })
                .lean(),
        ]);

        const submittedApplicationIds = new Set(ppts.map((p: any) => idOf(p.applicationId)));
        const teamsNotSubmitted = approvedApplications.filter(
            (application: any) => !submittedApplicationIds.has(idOf(application._id)),
        );
        const by = (status: ProjectPPTStatus) => ppts.filter((p: any) => p.status === status);

        return {
            counts: {
                approvedProjects: approvedApplications.length,
                notSubmitted: teamsNotSubmitted.length,
                submitted: ppts.length,
                pendingMentorReview: by("PENDING_MENTOR_REVIEW").length,
                pendingCoordinatorReview: by("PENDING_COORDINATOR_REVIEW").length,
                revisionRequired: by("REVISION_REQUIRED").length,
                rejectedByCoordinator: by("REJECTED_BY_COORDINATOR").length,
                fullyAllocated: by("APPROVED").length,
            },
            teamsNotSubmitted,
            pendingMentorReview: by("PENDING_MENTOR_REVIEW"),
            pendingCoordinatorReview: by("PENDING_COORDINATOR_REVIEW"),
            revisionRequired: by("REVISION_REQUIRED"),
            rejectedByCoordinator: by("REJECTED_BY_COORDINATOR"),
            fullyAllocated: by("APPROVED"),
        };
    }

    // ---------- single record ----------

    async getById(pptId: string, userId: string, role?: string) {
        if (!mongoose.isValidObjectId(pptId))
            fail("Invalid PPT id", 400, ERROR_CODES.VALIDATION_ERROR);
        const ppt: any = await this.signed(projectPPTModel.findById(pptId));
        if (!ppt) return fail("PPT submission not found", 404, ERROR_CODES.NOT_FOUND);

        const team = ppt.teamId;
        const isTeamMember =
            idOf(team?.leaderId) === userId ||
            (team?.memberIds ?? []).some((member: any) => idOf(member) === userId);
        const isMentor = idOf(ppt.mentorId) === userId;
        const isAdmin = role === "admin";
        const isCoordinator = !isAdmin && !isTeamMember && !isMentor ? await isLabCoordinator(userId, role) : false;

        if (!isTeamMember && !isMentor && !isAdmin && !isCoordinator)
            fail("You are not allowed to view this PPT submission", 403, ERROR_CODES.FORBIDDEN);
        return ppt;
    }
}

export = new ProjectPPTService();
