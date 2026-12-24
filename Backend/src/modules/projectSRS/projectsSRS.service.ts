import mongoose from "mongoose";
import fs from "fs";
import type { Express } from "express";
import projectSRSModel from "./projectSRS.model";
import projectApplicationModel from "../projectApplications/projectApplication.model";
import teamModel from "../teams/team.model";
import srsSubmissionConfigService from "./srsSubmissionConfig.service";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";
import {
    PROJECT_SRS_STATUSES,
    type IProjectSRSVersion,
    type ProjectSRSStatus,
} from "./projectSRS.type";
import {
    deleteSRSFromCloudinary,
    getSignedSRSUrl,
    uploadSRSToCloudinary,
} from "./projectSRS.cloudinary";
import { validateSRSFile } from "./projectSRS.fileValidation";
import { evaluateSRSUploadPermission } from "./projectSRS.rules";
import {
    PROJECT_DOCUMENTS_LOCKED_REASON,
    areProjectDocumentsUnlocked,
    getUnlockedApplicationIds,
} from "../projectDocuments/projectDocuments.gate";
import {
    canCoordinateStudent,
    getCoordinatorStudentIds,
    getUserTeamIds,
    isLabCoordinator,
} from "../projectPPTs/projectPPT.access";
import { SRS_ALLOWED_FORMATS, SRS_DEFAULT_MAX_FILE_SIZE_MB } from "./srsSubmissionConfig.type";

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

const teamPopulate = {
    path: "teamId",
    populate: [
        { path: "leaderId", select: "name email phoneNo department" },
        { path: "memberIds", select: "name email phoneNo department" },
    ],
};

class ProjectSRSService {
    // ---------- presentation helpers ----------

    private latestVersion(srs: any): any {
        const version = srs.versions.find((item: any) => item.versionNumber === srs.latestVersionNumber);
        if (!version) fail("Latest SRS version was not found", 500, ERROR_CODES.INTERNAL_SERVER_ERROR);
        return version;
    }

    private presentOne(doc: any): any {
        const obj = typeof doc.toObject === "function" ? doc.toObject() : doc;
        const current = obj.latestVersionNumber;
        obj.versions = (obj.versions || []).map((v: any) => ({
            ...v,
            // The stored URL is not publicly readable; always return a signed URL.
            fileUrl: getSignedSRSUrl(v.cloudinaryPublicId),
            isCurrent: v.versionNumber === current,
        }));
        obj.currentVersion = obj.versions.find((v: any) => v.isCurrent) ?? null;

        // Flat, chronological review history across all versions and both stages.
        const history: any[] = [];
        for (const v of obj.versions) {
            for (const [stage, review] of [["MENTOR", v.mentorReview], ["LAB", v.labReview]] as const) {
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
            .populate(teamPopulate)
            .populate("versions.uploadedBy", "name email")
            .populate("versions.mentorReview.reviewerId", "name email")
            .populate("versions.labReview.reviewerId", "name email");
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
                fail("SRS file is required in the 'srs' form-data field", 400, ERROR_CODES.VALIDATION_ERROR);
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
                        ? "Team members have read-only access. Only the team leader can upload the SRS"
                        : "Only the team leader who submitted the application can upload its SRS",
                    403,
                    ERROR_CODES.FORBIDDEN,
                );
            if (application.status !== "APPROVED")
                fail(
                    "SRS can be submitted only after final admin approval of the project proposal",
                    409,
                    ERROR_CODES.VALIDATION_ERROR,
                );
            if (!application.projectId || !application.mentorId)
                fail("Approved application is missing project or mentor information", 409, ERROR_CODES.VALIDATION_ERROR);

            const [existing, config, documentsUnlocked] = await Promise.all([
                projectSRSModel.findOne({ applicationId: application._id }),
                srsSubmissionConfigService.getRaw(),
                areProjectDocumentsUnlocked(application._id),
            ]);

            // Same rule function that powers the "can I upload?" flag in responses.
            // The team's PPT must be approved first, even when the admin has enabled SRS uploads.
            const permission = evaluateSRSUploadPermission({ config, srs: existing, isLeader, documentsUnlocked });
            if (!permission.canUpload)
                fail(permission.reason ?? "Upload is not allowed", permission.httpStatus, ERROR_CODES.VALIDATION_ERROR);

            const file = validateSRSFile(upload, {
                allowedFormats: config?.allowedFormats ?? SRS_ALLOWED_FORMATS,
                maxFileSizeMB: config?.maxFileSizeMB ?? SRS_DEFAULT_MAX_FILE_SIZE_MB,
            });

            const cloudFile = await uploadSRSToCloudinary(upload.path, file.fileName);
            const newVersion = (versionNumber: number): IProjectSRSVersion => ({
                versionNumber,
                ...file,
                fileUrl: cloudFile.secureUrl,
                cloudinaryPublicId: cloudFile.publicId,
                uploadedBy: new mongoose.Types.ObjectId(userId),
                uploadedAt: new Date(),
                mentorReview: { decision: "PENDING" },
                labReview: { decision: "PENDING" },
            });

            try {
                if (!existing) {
                    try {
                        const created = await projectSRSModel.create({
                            applicationId: application._id,
                            projectId: application.projectId,
                            teamId: application.teamId,
                            studentId: application.studentId,
                            mentorId: application.mentorId,
                            status: "PENDING_MENTOR_REVIEW",
                            latestVersionNumber: 1,
                            versions: [newVersion(1)],
                        });
                        return await this.signed(projectSRSModel.findById(created._id));
                    } catch (error: any) {
                        if (error?.code === 11000)
                            fail("An SRS has already been submitted for this application", 409, ERROR_CODES.VALIDATION_ERROR);
                        throw error;
                    }
                }

                // Revision: atomic against double-submits; the new upload becomes the current version
                // and restarts the review at the mentor. Older versions are never modified.
                const nextVersion = existing.latestVersionNumber + 1;
                const updated = await projectSRSModel.findOneAndUpdate(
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
                    fail("The SRS changed while uploading. Refresh and try again", 409, ERROR_CODES.VALIDATION_ERROR);
                return await this.signed(projectSRSModel.findById(existing._id));
            } catch (error) {
                try {
                    await deleteSRSFromCloudinary(cloudFile.publicId);
                } catch (cleanupError) {
                    console.error("Failed to clean up orphaned SRS in Cloudinary:", cleanupError);
                }
                throw error;
            }
        } finally {
            // Safety net: the temp file is removed on every path (validation failures included).
            if (uploadedFile?.path && fs.existsSync(uploadedFile.path)) {
                try {
                    fs.unlinkSync(uploadedFile.path);
                } catch (cleanupError) {
                    console.error("Failed to remove temporary SRS file:", cleanupError);
                }
            }
        }
    }

    // ---------- team (leader + members): read ----------

    async getMySRS(userId: string) {
        const teamIds = await getUserTeamIds(userId);
        return this.signed(projectSRSModel.find({ teamId: { $in: teamIds } }).sort({ updatedAt: -1 }));
    }

    /**
     * Everything the student SRS page needs: submission rules (deadline, sample), and for each of the
     * team's approved projects the SRS (or null), plus whether THIS user may upload right now.
     */
    async getMyOverview(userId: string) {
        const teamIds = await getUserTeamIds(userId);
        const [config, applications, srsList] = await Promise.all([
            srsSubmissionConfigService.getRaw(),
            projectApplicationModel
                .find({ teamId: { $in: teamIds }, status: "APPROVED" })
                .populate("projectId")
                .populate("mentorId", "name email phoneNo department")
                .populate(teamPopulate)
                .sort({ approvedAt: -1 }),
            this.signed(projectSRSModel.find({ teamId: { $in: teamIds } }).sort({ updatedAt: -1 })) as Promise<any[]>,
        ]);

        const unlockedIds = await getUnlockedApplicationIds(applications.map((application: any) => application._id));

        const items = applications.map((application: any) => {
            const srs = srsList.find((s: any) => idOf(s.applicationId) === idOf(application._id)) ?? null;
            const isLeader = idOf(application.teamId?.leaderId) === userId;
            const documentsUnlocked = unlockedIds.has(idOf(application._id));
            const permission = evaluateSRSUploadPermission({ config, srs, isLeader, documentsUnlocked });
            return {
                application,
                team: application.teamId,
                role: isLeader ? "LEADER" : "MEMBER",
                // false until this team's PPT is approved, regardless of the admin's SRS setting
                documentsUnlocked,
                lockReason: documentsUnlocked ? null : PROJECT_DOCUMENTS_LOCKED_REASON,
                srs,
                uploadPermission: {
                    canUpload: permission.canUpload,
                    mode: permission.mode,
                    reason: permission.reason,
                },
            };
        });

        return { config: srsSubmissionConfigService.present(config), items };
    }

    // ---------- mentor ----------

    async getMentorQueue(mentorId: string) {
        return this.signed(
            projectSRSModel.find({ mentorId, status: "PENDING_MENTOR_REVIEW" }).sort({ updatedAt: 1 }),
        );
    }

    async mentorReview(srsId: string, mentorId: string, input: ReviewInput) {
        if (!mongoose.isValidObjectId(srsId)) fail("Invalid SRS id", 400, ERROR_CODES.VALIDATION_ERROR);
        if (input?.approved !== true && input?.approved !== false)
            fail("approved must be true or false", 400, ERROR_CODES.VALIDATION_ERROR);
        const approved = input.approved === true;

        const srs = await projectSRSModel.findById(srsId);
        if (!srs) return fail("SRS submission not found", 404, ERROR_CODES.NOT_FOUND);
        if (srs.mentorId.toString() !== mentorId)
            fail("Only the assigned mentor can review this SRS", 403, ERROR_CODES.FORBIDDEN);
        if (srs.status !== "PENDING_MENTOR_REVIEW")
            fail("SRS is not awaiting mentor review", 409, ERROR_CODES.VALIDATION_ERROR);
        this.assertCurrentVersion(srs, input.versionNumber);

        const comment = (input.rejectionReason || input.comment || "").trim();
        if (!approved && !comment)
            fail("Mentor must provide remarks when requesting a revision", 400, ERROR_CODES.VALIDATION_ERROR);

        // Atomic: only the CURRENT version of an SRS still pending mentor review can be decided.
        const current = srs.latestVersionNumber;
        const updated = await projectSRSModel.findOneAndUpdate(
            { _id: srs._id, mentorId, status: "PENDING_MENTOR_REVIEW", latestVersionNumber: current },
            {
                $set: {
                    status: approved ? "PENDING_LAB_REVIEW" : "REVISION_REQUIRED",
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
            fail("This SRS was updated or already reviewed. Refresh and try again", 409, ERROR_CODES.VALIDATION_ERROR);
        return this.signed(projectSRSModel.findById(srs._id));
    }

    // ---------- lab faculty ----------

    // Lab faculty only see SRS documents of the sections assigned to them.
    async getLabQueue(labFacultyId: string, role?: string) {
        const filter: Record<string, unknown> = { status: "PENDING_LAB_REVIEW" };
        const studentIds = await getCoordinatorStudentIds(labFacultyId, role);
        if (studentIds) filter.studentId = { $in: studentIds };
        return this.signed(projectSRSModel.find(filter).sort({ updatedAt: 1 }));
    }

    async labReview(srsId: string, labFacultyId: string, input: ReviewInput, role?: string) {
        if (!mongoose.isValidObjectId(srsId)) fail("Invalid SRS id", 400, ERROR_CODES.VALIDATION_ERROR);
        if (input?.approved !== true && input?.approved !== false)
            fail("approved must be true or false", 400, ERROR_CODES.VALIDATION_ERROR);
        const approved = input.approved === true;

        const srs = await projectSRSModel.findById(srsId);
        if (!srs) return fail("SRS submission not found", 404, ERROR_CODES.NOT_FOUND);
        if (srs.status !== "PENDING_LAB_REVIEW")
            fail("SRS is not awaiting lab faculty review", 409, ERROR_CODES.VALIDATION_ERROR);
        if (!(await canCoordinateStudent(labFacultyId, String(srs.studentId), role)))
            fail("This SRS belongs to a section that is not assigned to you", 403, ERROR_CODES.FORBIDDEN);
        this.assertCurrentVersion(srs, input.versionNumber);

        const version: any = this.latestVersion(srs);
        if (version.mentorReview?.decision !== "APPROVED")
            fail("The current SRS version must be approved by the mentor first", 409, ERROR_CODES.VALIDATION_ERROR);

        const comment = (input.rejectionReason || input.comment || "").trim();
        if (!approved && !comment)
            fail("Lab faculty must provide remarks when requesting a revision", 400, ERROR_CODES.VALIDATION_ERROR);

        // Approval accepts the SRS. A rejection sends it back to the team for a new version (the
        // application itself is not affected); the new version starts again at the mentor.
        const current = srs.latestVersionNumber;
        const updated = await projectSRSModel.findOneAndUpdate(
            { _id: srs._id, status: "PENDING_LAB_REVIEW", latestVersionNumber: current },
            {
                $set: {
                    status: approved ? "ACCEPTED" : "REVISION_REQUIRED",
                    "versions.$[v].labReview": {
                        decision: approved ? "APPROVED" : "REJECTED",
                        reviewerId: new mongoose.Types.ObjectId(labFacultyId),
                        comment,
                        reviewedAt: new Date(),
                    },
                },
            },
            { new: true, arrayFilters: [{ "v.versionNumber": current }] },
        );
        if (!updated)
            fail("This SRS was updated or already reviewed. Refresh and try again", 409, ERROR_CODES.VALIDATION_ERROR);
        return this.signed(projectSRSModel.findById(srs._id));
    }

    /** A review must target the exact current version; reviews of older versions are stale. */
    private assertCurrentVersion(srs: { latestVersionNumber: number }, versionNumber?: number) {
        if (versionNumber !== undefined && versionNumber !== null && Number(versionNumber) !== srs.latestVersionNumber)
            fail(
                `Version ${versionNumber} is no longer current (current is version ${srs.latestVersionNumber}). Only the current version can be reviewed`,
                409,
                ERROR_CODES.VALIDATION_ERROR,
            );
    }

    // ---------- admin ----------

    async getAdminAll(filter: { status?: string; page?: number; limit?: number }) {
        const query: Record<string, unknown> = {};
        if (filter.status) {
            if (!(PROJECT_SRS_STATUSES as readonly string[]).includes(filter.status))
                fail(`status must be one of: ${PROJECT_SRS_STATUSES.join(", ")}`, 400, ERROR_CODES.VALIDATION_ERROR);
            query.status = filter.status as ProjectSRSStatus;
        }
        const page = Math.max(1, Number(filter.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(filter.limit) || 50));
        const [data, total] = await Promise.all([
            this.signed(projectSRSModel.find(query).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit)),
            projectSRSModel.countDocuments(query),
        ]);
        return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
    }

    /** Dashboard: who has/hasn't submitted and where every submission stands. */
    async getAdminSummary() {
        const summaryTeamPopulate = {
            path: "teamId",
            populate: [
                { path: "leaderId", select: "name email" },
                { path: "memberIds", select: "name email" },
            ],
        };
        const [approvedApplications, srsList] = await Promise.all([
            projectApplicationModel
                .find({ status: "APPROVED" })
                .populate("projectId", "title domain")
                .populate("mentorId", "name email")
                .populate(summaryTeamPopulate)
                .lean(),
            projectSRSModel
                .find()
                .select("-versions")
                .populate("projectId", "title domain")
                .populate("mentorId", "name email")
                .populate(summaryTeamPopulate)
                .sort({ updatedAt: -1 })
                .lean(),
        ]);

        // Only teams whose PPT is approved can submit an SRS, so only they are "expected" to.
        const unlockedIds = await getUnlockedApplicationIds(approvedApplications.map((application: any) => application._id));
        const eligibleApplications = approvedApplications.filter((application: any) =>
            unlockedIds.has(idOf(application._id)),
        );
        const submittedApplicationIds = new Set(srsList.map((s: any) => idOf(s.applicationId)));
        const teamsNotSubmitted = eligibleApplications.filter(
            (application: any) => !submittedApplicationIds.has(idOf(application._id)),
        );
        const by = (status: ProjectSRSStatus) => srsList.filter((s: any) => s.status === status);

        return {
            counts: {
                approvedProjects: approvedApplications.length,
                awaitingPPTApproval: approvedApplications.length - eligibleApplications.length,
                eligibleTeams: eligibleApplications.length,
                notSubmitted: teamsNotSubmitted.length,
                submitted: srsList.length,
                pendingMentorReview: by("PENDING_MENTOR_REVIEW").length,
                pendingLabReview: by("PENDING_LAB_REVIEW").length,
                revisionRequired: by("REVISION_REQUIRED").length,
                accepted: by("ACCEPTED").length,
            },
            teamsNotSubmitted,
        };
    }

    // ---------- single record ----------

    async getById(srsId: string, userId: string, role?: string) {
        if (!mongoose.isValidObjectId(srsId)) fail("Invalid SRS id", 400, ERROR_CODES.VALIDATION_ERROR);
        const srs: any = await this.signed(projectSRSModel.findById(srsId));
        if (!srs) return fail("SRS submission not found", 404, ERROR_CODES.NOT_FOUND);

        const team = srs.teamId;
        const isTeamMember =
            idOf(team?.leaderId) === userId ||
            (team?.memberIds ?? []).some((member: any) => idOf(member) === userId);
        const isMentor = idOf(srs.mentorId) === userId;
        const isAdmin = role === "admin";
        const isLabFaculty =
            !isAdmin && !isTeamMember && !isMentor && (await isLabCoordinator(userId, role))
                ? await canCoordinateStudent(userId, idOf(srs.studentId), role)
                : false;

        if (!isTeamMember && !isMentor && !isAdmin && !isLabFaculty)
            fail("You are not allowed to view this SRS submission", 403, ERROR_CODES.FORBIDDEN);
        return srs;
    }
}

export = new ProjectSRSService();
