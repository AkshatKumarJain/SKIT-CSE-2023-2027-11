import fs from "fs";
import type { Express } from "express";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";

const MIME_BY_EXTENSION: Record<string, string> = {
    ".ppt": "application/vnd.ms-powerpoint",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

const invalid = (message: string): never => {
    throw new AppError(message, 400, ERROR_CODES.VALIDATION_ERROR);
};

export interface ValidatedPPTFile {
    fileName: string;
    mimeType: string;
    fileSize: number;
}

/**
 * Validates an uploaded PowerPoint file against the admin-configured rules:
 * extension, MIME type, size, and the real file signature (not just the browser-supplied type).
 */
export const validatePPTFile = (
    file: Express.Multer.File | undefined,
    rules: { allowedFormats: readonly string[]; maxFileSizeMB: number },
): ValidatedPPTFile => {
    if (!file) return invalid("PPT file is required");

    const fileName = file.originalname?.trim() ?? "";
    const mimeType = file.mimetype?.trim() ?? "";
    const fileSize = file.size;
    const extension = (/\.[^./\\]+$/.exec(fileName)?.[0] ?? "").toLowerCase();

    if (!extension || !MIME_BY_EXTENSION[extension])
        return invalid("Only .ppt and .pptx files are allowed");
    if (!rules.allowedFormats.includes(extension))
        return invalid(`Only ${rules.allowedFormats.join(", ")} files are allowed for this submission`);
    if (MIME_BY_EXTENSION[extension] !== mimeType)
        return invalid("Unsupported PPT file type");

    const maxBytes = rules.maxFileSizeMB * 1024 * 1024;
    if (!Number.isInteger(fileSize) || fileSize <= 0 || fileSize > maxBytes)
        return invalid(`PPT file size must be greater than 0 and at most ${rules.maxFileSizeMB} MB`);

    if (!file.path || !fs.existsSync(file.path))
        return invalid("Uploaded PPT temporary file was not found");

    const signature = Buffer.alloc(8);
    const fd = fs.openSync(file.path, "r");
    try { fs.readSync(fd, signature, 0, 8, 0); }
    finally { fs.closeSync(fd); }
    const isPptx = extension === ".pptx";
    const hasZipSignature = signature[0] === 0x50 && signature[1] === 0x4b;
    const hasOleSignature = signature.equals(
        Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
    );
    if ((isPptx && !hasZipSignature) || (!isPptx && !hasOleSignature))
        return invalid("The uploaded file content does not match a PowerPoint file");

    return { fileName, mimeType, fileSize };
};
