import mongoose, { HydratedDocument } from "mongoose";

/**
 * SRS workflow
 *   leader uploads  -> PENDING_MENTOR_REVIEW
 *   mentor approves -> PENDING_LAB_REVIEW      (mentor rejects -> REVISION_REQUIRED)
 *   lab faculty approves -> ACCEPTED           (lab faculty rejects -> REVISION_REQUIRED)
 * A revision always starts again at the mentor.
 */
export const PROJECT_SRS_STATUSES = [
    "PENDING_MENTOR_REVIEW",
    "PENDING_LAB_REVIEW",
    "REVISION_REQUIRED",
    "ACCEPTED",
] as const;
export type ProjectSRSStatus = (typeof PROJECT_SRS_STATUSES)[number];

export const SRS_REVIEW_DECISIONS = ["PENDING", "APPROVED", "REJECTED"] as const;
export type SRSReviewDecision = (typeof SRS_REVIEW_DECISIONS)[number];

export interface ISRSReview {
    decision: SRSReviewDecision;
    reviewerId?: mongoose.Types.ObjectId | null;
    comment?: string;
    reviewedAt?: Date | null;
}

export interface IProjectSRSVersion {
    versionNumber: number;
    fileUrl: string;
    cloudinaryPublicId: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    uploadedBy: mongoose.Types.ObjectId;
    uploadedAt: Date;
    mentorReview: ISRSReview;
    labReview: ISRSReview;
}

export interface IProjectSRS {
    _id: mongoose.Types.ObjectId;
    applicationId: mongoose.Types.ObjectId;
    projectId: mongoose.Types.ObjectId;
    teamId: mongoose.Types.ObjectId;
    studentId: mongoose.Types.ObjectId; // team leader (user id)
    mentorId: mongoose.Types.ObjectId;
    status: ProjectSRSStatus;
    latestVersionNumber: number;
    versions: IProjectSRSVersion[];
    createdAt?: Date;
    updatedAt?: Date;
}

export type ProjectSRSDocument = HydratedDocument<IProjectSRS>;
