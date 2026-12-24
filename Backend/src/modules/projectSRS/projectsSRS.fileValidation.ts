import fs from "fs";
import type { Express } from "express";
import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";

export const SRS_MIME_BY_EXTENSION: Record<string, string> = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

const invalid = (message: string): never => {
    throw new AppError(message, 400, ERROR_CODES.VALIDATION_ERROR);
};

export interface ValidatedSRSFile {
    fileName: string;
    mimeType: string;
    fileSize: number;
}

/**
 * Validates an uploaded SRS document against the admin-configured rules:
 * extension, MIME type, size, and the real file signature (not just the browser-supplied type).
 */
export const validateSRSFile = (
    file: Express.Multer.File | undefined,
    rules: { allowedFormats: readonly string[]; maxFileSizeMB: number },
): ValidatedSRSFile => {
    if (!file) return invalid("SRS file is required");

    const fileName = file.originalname?.trim() ?? "";
    const mimeType = file.mimetype?.trim() ?? "";
    const fileSize = file.size;
    const extension = (/\.[^./\\]+$/.exec(fileName)?.[0] ?? "").toLowerCase();

    if (!extension || !SRS_MIME_BY_EXTENSION[extension])
        return invalid("Only .pdf, .doc and .docx files are allowed");
    if (!rules.allowedFormats.includes(extension))
        return invalid(`Only ${rules.allowedFormats.join(", ")} files are allowed for this submission`);
    if (SRS_MIME_BY_EXTENSION[extension] !== mimeType) return invalid("Unsupported SRS file type");

    const maxBytes = rules.maxFileSizeMB * 1024 * 1024;
    if (!Number.isInteger(fileSize) || fileSize <= 0 || fileSize > maxBytes)
        return invalid(`SRS file size must be greater than 0 and at most ${rules.maxFileSizeMB} MB`);

    if (!file.path || !fs.existsSync(file.path))
        return invalid("Uploaded SRS temporary file was not found");

    const signature = Buffer.alloc(8);
    const fd = fs.openSync(file.path, "r");
    try {
        fs.readSync(fd, signature, 0, 8, 0);
    } finally {
        fs.closeSync(fd);
    }

    const hasPdfSignature = signature.subarray(0, 4).equals(Buffer.from("%PDF"));
    const hasZipSignature = signature[0] === 0x50 && signature[1] === 0x4b;
    const hasOleSignature = signature.equals(
        Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
    );
    const matches =
        (extension === ".pdf" && hasPdfSignature) ||
        (extension === ".docx" && hasZipSignature) ||
        (extension === ".doc" && hasOleSignature);
    if (!matches) return invalid("The uploaded file content does not match its file type");

    return { fileName, mimeType, fileSize };
};
