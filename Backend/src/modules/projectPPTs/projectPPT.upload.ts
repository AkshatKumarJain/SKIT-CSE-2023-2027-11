import multer from "multer";
import path from "path";
import fs from "fs";
import type { Request, Response, NextFunction, RequestHandler } from "express";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";
import { PPT_HARD_MAX_FILE_SIZE_MB } from "./pptSubmissionConfig.type";

// Hard ceiling only. The admin-configured limit (maxFileSizeMB) is enforced in the service.
const MAX_PPT_SIZE = PPT_HARD_MAX_FILE_SIZE_MB * 1024 * 1024;
const UPLOAD_DIR = path.join(process.cwd(), "public", "project-ppts-temp");
const MIME_BY_EXTENSION: Record<string, string> = {
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const upload = multer({
    storage: multer.diskStorage({
        destination: (_req, _file, callback) => callback(null, UPLOAD_DIR),
        filename: (_req, file, callback) => {
            const extension = path.extname(file.originalname).toLowerCase();
            callback(null, `ppt-${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
        },
    }),
    limits: { fileSize: MAX_PPT_SIZE, files: 1 },
    fileFilter: (_req, file, callback) => {
        const extension = path.extname(file.originalname).toLowerCase();
        if (!MIME_BY_EXTENSION[extension] || MIME_BY_EXTENSION[extension] !== file.mimetype) {
            return callback(
                new AppError("Only valid .ppt or .pptx files are allowed", 400, ERROR_CODES.VALIDATION_ERROR),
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
                        ? `PPT file is too large (maximum ${PPT_HARD_MAX_FILE_SIZE_MB} MB)`
                        : error.message;
                return next(new AppError(message, 400, ERROR_CODES.VALIDATION_ERROR));
            }
            next(error);
        });

export const uploadPPTFile = wrap(upload.single("ppt"));
// Admin's sample/reference PPT format.
export const uploadSamplePPTFile = wrap(upload.single("sample"));
