import multer from "multer";
import path from "path";
import fs from "fs";
import type { Request, Response, NextFunction, RequestHandler } from "express";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";
import { SRS_HARD_MAX_FILE_SIZE_MB } from "./srsSubmissionConfig.type";
import { SRS_MIME_BY_EXTENSION } from "./projectSRS.fileValidation";

// Hard ceiling only. The admin-configured limit (maxFileSizeMB) is enforced in the service.
const MAX_SRS_SIZE = SRS_HARD_MAX_FILE_SIZE_MB * 1024 * 1024;
const UPLOAD_DIR = path.join(process.cwd(), "public", "project-srs-temp");

if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const upload = multer({
    storage: multer.diskStorage({
        destination: (_req, _file, callback) => callback(null, UPLOAD_DIR),
        filename: (_req, file, callback) => {
            const extension = path.extname(file.originalname).toLowerCase();
            callback(null, `srs-${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
        },
    }),
    limits: { fileSize: MAX_SRS_SIZE, files: 1 },
    fileFilter: (_req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();
        if (!SRS_MIME_BY_EXTENSION[extension] || SRS_MIME_BY_EXTENSION[extension] !== file.mimetype) {
            return callback(
                new AppError("Only valid .pdf, .doc or .docx files are allowed", 400, ERROR_CODES.VALIDATION_ERROR),
            );
        }
        callback(null, true);
    },
});

// Turn multer's own errors (file too large, unexpected field...) into clean 400 responses.
const wrap = (handler: RequestHandler): RequestHandler =>
    (req: Request, res: Response, next: NextFunction) =>
        handler(req, res, (error?: unknown) => {
            if (error instanceof multer.MulterError) {
                const message =
                    error.code === "LIMIT_FILE_SIZE"
                        ? `SRS file is too large (maximum ${SRS_HARD_MAX_FILE_SIZE_MB} MB)`
                        : error.message;
                return next(new AppError(message, 400, ERROR_CODES.VALIDATION_ERROR));
            }
            next(error);
        });

export const uploadSRSFile = wrap(upload.single("srs"));
// Admin's sample/reference SRS format.
export const uploadSampleSRSFile = wrap(upload.single("sample"));
