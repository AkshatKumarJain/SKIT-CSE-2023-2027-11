import mongoose, { HydratedDocument } from "mongoose";

export const SRS_SUBMISSION_STATUSES = ["OPEN", "CLOSED"] as const;
export type SRSSubmissionStatus = (typeof SRS_SUBMISSION_STATUSES)[number];

export const SRS_ALLOWED_FORMATS = [".pdf", ".doc", ".docx"] as const;
export type SRSAllowedFormat = (typeof SRS_ALLOWED_FORMATS)[number];

// Hard ceiling enforced by the upload middleware; the admin-configured limit must be <= this.
export const SRS_HARD_MAX_FILE_SIZE_MB = 50;
export const SRS_DEFAULT_MAX_FILE_SIZE_MB = 10;

// There is exactly one active configuration document.
export const SRS_CONFIG_KEY = "DEFAULT";

export interface ISRSSampleFormat {
    fileUrl: string;
    cloudinaryPublicId: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    uploadedBy: mongoose.Types.ObjectId;
    uploadedAt: Date;
}

export interface ISRSSubmissionConfig {
    _id: mongoose.Types.ObjectId;
    key: string;
    title: string;
    instructions: string;
    startDate: Date;
    deadline: Date;
    revisionDeadline?: Date | null;
    allowLateSubmission: boolean;
    allowedFormats: SRSAllowedFormat[];
    maxFileSizeMB: number;
    status: SRSSubmissionStatus;
    sampleFormat?: ISRSSampleFormat | null;
    updatedBy?: mongoose.Types.ObjectId | null;
    createdAt?: Date;
    updatedAt?: Date;
}

export type SRSSubmissionConfigDocument = HydratedDocument<ISRSSubmissionConfig>;

export type SRSSubmissionPhase = "NOT_STARTED" | "OPEN" | "DEADLINE_PASSED" | "CLOSED";
