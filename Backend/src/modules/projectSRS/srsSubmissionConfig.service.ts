import mongoose from "mongoose";
import fs from "fs";
import type { Express } from "express";
import configModel from "./srsSubmissionConfig.model";
import {
    SRS_ALLOWED_FORMATS,
    SRS_CONFIG_KEY,
    SRS_DEFAULT_MAX_FILE_SIZE_MB,
    SRS_HARD_MAX_FILE_SIZE_MB,
    SRS_SUBMISSION_STATUSES,
    type ISRSSubmissionConfig,
    type SRSAllowedFormat,
    type SRSSubmissionStatus,
} from "./srsSubmissionConfig.type";
import { getSRSSubmissionPhase } from "./projectSRS.rules";
import { validateSRSFile } from "./projectSRS.fileValidation";
import {
    deleteSRSFromCloudinary,
    getSignedSRSUrl,
    uploadSRSToCloudinary,
} from "./projectSRS.cloudinary";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";

const fail: (message: string, status: number, code: string) => never = (message, status, code) => {
    throw new AppError(message, status, code);
};
const bad = (message: string): never => fail(message, 400, ERROR_CODES.VALIDATION_ERROR);

type ConfigInput = {
    title?: unknown;
    instructions?: unknown;
    startDate?: unknown;
    deadline?: unknown;
    revisionDeadline?: unknown;
    allowLateSubmission?: unknown;
    allowedFormats?: unknown;
    maxFileSizeMB?: unknown;
    status?: unknown;
};

const SAMPLE_FOLDER = "srs-sample-formats";

const parseDate = (value: unknown, field: string): Date => {
    const date = new Date(value as string);
    if (value === undefined || value === null || value === "" || Number.isNaN(date.getTime()))
        return bad(`${field} must be a valid date`);
    return date;
};

class SRSSubmissionConfigService {
    /** Config as returned to clients: signed sample URL + server-computed phase and time. */
    present(config: any) {
        if (!config) return null;
        const obj = typeof config.toObject === "function" ? config.toObject() : { ...config };
        if (obj.sampleFormat?.cloudinaryPublicId) {
            obj.sampleFormat = {
                ...obj.sampleFormat,
                fileUrl: getSignedSRSUrl(obj.sampleFormat.cloudinaryPublicId),
            };
        }
        const now = new Date();
        obj.phase = getSRSSubmissionPhase(obj, now);
        obj.serverTime = now;
        return obj;
    }

    /** Raw document (no presentation) - used by the SRS service for rule enforcement. */
    async getRaw() {
        return configModel.findOne({ key: SRS_CONFIG_KEY });
    }

    async getCurrent() {
        return this.present(await this.getRaw());
    }

    private parseFormats(value: unknown): SRSAllowedFormat[] {
        if (!Array.isArray(value) || value.length === 0)
            return bad("allowedFormats must be a non-empty array");
        const formats = [...new Set(value.map((item) => String(item).trim().toLowerCase()))];
        const invalid = formats.filter((f) => !(SRS_ALLOWED_FORMATS as readonly string[]).includes(f));
        if (invalid.length)
            return bad(`Unsupported formats: ${invalid.join(", ")}. Allowed: ${SRS_ALLOWED_FORMATS.join(", ")}`);
        return formats as SRSAllowedFormat[];
    }

    /** Create the configuration, or update the existing one (single configuration document). */
    async upsert(adminId: string, input: ConfigInput) {
        if (!mongoose.isValidObjectId(adminId))
            fail("Invalid authenticated user id", 401, ERROR_CODES.UNAUTHORIZED);

        const existing = await this.getRaw();
        const merged: Partial<ISRSSubmissionConfig> & Record<string, any> = {};

        const title = input.title !== undefined ? String(input.title).trim() : existing?.title;
        if (!title) return bad("Submission title is required");
        merged.title = title;

        merged.instructions =
            input.instructions !== undefined ? String(input.instructions).trim() : existing?.instructions ?? "";

        const startDate = input.startDate !== undefined ? parseDate(input.startDate, "startDate") : existing?.startDate;
        const deadline = input.deadline !== undefined ? parseDate(input.deadline, "deadline") : existing?.deadline;
        if (!startDate) return bad("startDate is required");
        if (!deadline) return bad("deadline is required");
        if (startDate.getTime() >= deadline.getTime()) return bad("deadline must be after startDate");
        merged.startDate = startDate;
        merged.deadline = deadline;

        let revisionDeadline: Date | null = existing?.revisionDeadline ?? null;
        if (input.revisionDeadline !== undefined)
            revisionDeadline =
                input.revisionDeadline === null || input.revisionDeadline === ""
                    ? null
                    : parseDate(input.revisionDeadline, "revisionDeadline");
        if (revisionDeadline && revisionDeadline.getTime() < deadline.getTime())
            return bad("revisionDeadline cannot be before the submission deadline");
        merged.revisionDeadline = revisionDeadline;

        if (input.allowLateSubmission !== undefined) {
            if (typeof input.allowLateSubmission !== "boolean") return bad("allowLateSubmission must be true or false");
            merged.allowLateSubmission = input.allowLateSubmission;
        } else merged.allowLateSubmission = existing?.allowLateSubmission ?? false;

        merged.allowedFormats =
            input.allowedFormats !== undefined
                ? this.parseFormats(input.allowedFormats)
                : existing?.allowedFormats ?? [...SRS_ALLOWED_FORMATS];

        if (input.maxFileSizeMB !== undefined) {
            const mb = Number(input.maxFileSizeMB);
            if (!Number.isFinite(mb) || mb < 1 || mb > SRS_HARD_MAX_FILE_SIZE_MB)
                return bad(`maxFileSizeMB must be between 1 and ${SRS_HARD_MAX_FILE_SIZE_MB}`);
            merged.maxFileSizeMB = mb;
        } else merged.maxFileSizeMB = existing?.maxFileSizeMB ?? SRS_DEFAULT_MAX_FILE_SIZE_MB;

        if (input.status !== undefined) {
            if (!(SRS_SUBMISSION_STATUSES as readonly string[]).includes(String(input.status)))
                return bad("status must be OPEN or CLOSED");
            merged.status = input.status as SRSSubmissionStatus;
        } else merged.status = existing?.status ?? "OPEN";

        merged.updatedBy = new mongoose.Types.ObjectId(adminId);

        // Single document keyed by `key`; upsert keeps the sample format untouched.
        const saved = await configModel.findOneAndUpdate(
            { key: SRS_CONFIG_KEY },
            { $set: merged, $setOnInsert: { key: SRS_CONFIG_KEY } },
            { new: true, upsert: true, runValidators: true },
        );
        return this.present(saved);
    }

    /** Admin switch: OPEN lets team leaders upload, CLOSED stops every upload. */
    async setStatus(adminId: string, status: unknown) {
        if (!(SRS_SUBMISSION_STATUSES as readonly string[]).includes(String(status)))
            return bad("status must be OPEN or CLOSED");
        const saved = await configModel.findOneAndUpdate(
            { key: SRS_CONFIG_KEY },
            { $set: { status, updatedBy: adminId } },
            { new: true },
        );
        if (!saved) return fail("SRS submission has not been configured yet", 404, ERROR_CODES.NOT_FOUND);
        return this.present(saved);
    }

    async uploadSample(adminId: string, file?: Express.Multer.File) {
        try {
            if (!mongoose.isValidObjectId(adminId))
                fail("Invalid authenticated user id", 401, ERROR_CODES.UNAUTHORIZED);
            if (!file) return bad("Sample SRS file is required in the 'sample' form-data field");
            const config = await this.getRaw();
            if (!config)
                return fail(
                    "Create the SRS submission configuration before uploading a sample format",
                    409,
                    ERROR_CODES.VALIDATION_ERROR,
                );

            // The sample may be any supported document format, regardless of the student format rules.
            const meta = validateSRSFile(file, {
                allowedFormats: SRS_ALLOWED_FORMATS,
                maxFileSizeMB: SRS_HARD_MAX_FILE_SIZE_MB,
            });
            const cloud = await uploadSRSToCloudinary(file.path, meta.fileName, SAMPLE_FOLDER);
            const previousPublicId = config.sampleFormat?.cloudinaryPublicId;
            try {
                config.sampleFormat = {
                    fileUrl: cloud.secureUrl,
                    cloudinaryPublicId: cloud.publicId,
                    fileName: meta.fileName,
                    mimeType: meta.mimeType,
                    fileSize: meta.fileSize,
                    uploadedBy: new mongoose.Types.ObjectId(adminId),
                    uploadedAt: new Date(),
                };
                config.updatedBy = new mongoose.Types.ObjectId(adminId);
                await config.save();
            } catch (error) {
                try {
                    await deleteSRSFromCloudinary(cloud.publicId);
                } catch (e) {
                    console.error("SRS sample cleanup failed:", e);
                }
                throw error;
            }
            if (previousPublicId) {
                try {
                    await deleteSRSFromCloudinary(previousPublicId);
                } catch (e) {
                    console.error("Old SRS sample cleanup failed:", e);
                }
            }
            return this.present(config);
        } finally {
            if (file?.path && fs.existsSync(file.path)) {
                try {
                    fs.unlinkSync(file.path);
                } catch (e) {
                    console.error("Temp file cleanup failed:", e);
                }
            }
        }
    }

    async deleteSample(adminId: string) {
        const config = await this.getRaw();
        if (!config) return fail("SRS submission has not been configured yet", 404, ERROR_CODES.NOT_FOUND);
        const publicId = config.sampleFormat?.cloudinaryPublicId;
        if (!publicId) return fail("No sample SRS format has been uploaded", 404, ERROR_CODES.NOT_FOUND);
        config.sampleFormat = null;
        config.updatedBy = new mongoose.Types.ObjectId(adminId);
        await config.save();
        try {
            await deleteSRSFromCloudinary(publicId);
        } catch (e) {
            console.error("SRS sample delete failed:", e);
        }
        return this.present(config);
    }
}

export = new SRSSubmissionConfigService();
