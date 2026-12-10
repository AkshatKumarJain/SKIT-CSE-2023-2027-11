import mongoose, { HydratedDocument } from "mongoose";

export const PPT_SUBMISSION_STATUSES = ["OPEN", "CLOSED"] as const;
export type PPTSubmissionStatus = (typeof PPT_SUBMISSION_STATUSES)[number];

export const PPT_ALLOWED_FORMATS = [".ppt", ".pptx"] as const;
export type PPTAllowedFormat = (typeof PPT_ALLOWED_FORMATS)[number];

// Hard ceiling enforced by the upload middleware; the admin-configured limit must be <= this.
export const PPT_HARD_MAX_FILE_SIZE_MB = 100;
export const PPT_DEFAULT_MAX_FILE_SIZE_MB = 20;

// There is exactly one active configuration document.
export const PPT_CONFIG_KEY = "DEFAULT";

export interface IPPTSampleFormat {
    fileUrl: string;
    cloudinaryPublicId: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    uploadedBy: mongoose.Types.ObjectId;
    uploadedAt: Date;
}

export interface IPPTSubmissionConfig {
    _id: mongoose.Types.ObjectId;
    key: string;
    title: string;
    instructions: string;
    startDate: Date;
    deadline: Date;
    revisionDeadline?: Date | null;
    allowLateSubmission: boolean;
    allowedFormats: PPTAllowedFormat[];
    maxFileSizeMB: number;
    status: PPTSubmissionStatus;
    sampleFormat?: IPPTSampleFormat | null;
    updatedBy?: mongoose.Types.ObjectId | null;
    createdAt?: Date;
    updatedAt?: Date;
}

export type PPTSubmissionConfigDocument = HydratedDocument<IPPTSubmissionConfig>;

export type PPTSubmissionPhase =
    | "NOT_STARTED"
    | "OPEN"
    | "DEADLINE_PASSED"
    | "CLOSED";
