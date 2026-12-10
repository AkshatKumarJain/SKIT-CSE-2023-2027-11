import mongoose from "mongoose";
import {
    IPPTSubmissionConfig,
    PPT_ALLOWED_FORMATS,
    PPT_CONFIG_KEY,
    PPT_DEFAULT_MAX_FILE_SIZE_MB,
    PPT_SUBMISSION_STATUSES,
} from "./pptSubmissionConfig.type";

const sampleFormatSchema = new mongoose.Schema(
    {
        fileUrl: { type: String, required: true, trim: true },
        cloudinaryPublicId: { type: String, required: true, trim: true },
        fileName: { type: String, required: true, trim: true },
        mimeType: { type: String, required: true, trim: true },
        fileSize: { type: Number, required: true, min: 1 },
        uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        uploadedAt: { type: Date, default: Date.now, required: true },
    },
    { _id: false },
);

const pptSubmissionConfigSchema = new mongoose.Schema<IPPTSubmissionConfig>(
    {
        key: { type: String, required: true, unique: true, default: PPT_CONFIG_KEY },
        title: { type: String, required: true, trim: true },
        instructions: { type: String, trim: true, default: "" },
        startDate: { type: Date, required: true },
        deadline: { type: Date, required: true },
        revisionDeadline: { type: Date, default: null },
        allowLateSubmission: { type: Boolean, default: false },
        allowedFormats: {
            type: [{ type: String, enum: PPT_ALLOWED_FORMATS }],
            default: [...PPT_ALLOWED_FORMATS],
        },
        maxFileSizeMB: { type: Number, min: 1, default: PPT_DEFAULT_MAX_FILE_SIZE_MB },
        status: { type: String, enum: PPT_SUBMISSION_STATUSES, default: "OPEN" },
        sampleFormat: { type: sampleFormatSchema, default: null },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    },
    { timestamps: true },
);

export default mongoose.model<IPPTSubmissionConfig>(
    "PPTSubmissionConfig",
    pptSubmissionConfigSchema,
);
