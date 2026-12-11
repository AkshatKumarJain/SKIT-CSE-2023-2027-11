import { AppError } from "../../errors/AppError";
import { ERROR_CODES } from "../../errors/errorCodes";

export function requireSection(value: unknown): string {
    if (typeof value !== "string" || !value.trim()) {
        throw new AppError("Section is required.", 400, ERROR_CODES.VALIDATION_ERROR);
    }
    return value.trim().toUpperCase();
}
