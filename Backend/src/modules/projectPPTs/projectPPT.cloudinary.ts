import { v2 as cloudinary } from "cloudinary";
import { randomUUID } from "crypto";
import path from "path";
import { Readable } from "stream";

const configureCloudinary = () => {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
        throw new Error(
            "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.",
        );
    }
    cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
};

export interface CloudinaryPPTUpload {
    secureUrl: string;
    publicId: string;
}

export const uploadPPTToCloudinary = async (
    buffer: Buffer,
    originalName: string,
): Promise<CloudinaryPPTUpload> => {
    configureCloudinary();
    const extension = path.extname(originalName).toLowerCase();
    const safeBase = path
        .basename(originalName, extension)
        .replace(/[^a-zA-Z0-9_-]/g, "-")
        .slice(0, 60) || "presentation";
    const publicId = `project-ppts/${Date.now()}-${randomUUID()}-${safeBase}${extension}`;

    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            { resource_type: "raw", public_id: publicId, overwrite: false, use_filename: false },
            (error, result) => {
                if (error || !result) return reject(error || new Error("Cloudinary upload failed"));
                resolve({ secureUrl: result.secure_url, publicId: result.public_id });
            },
        );
        Readable.from(buffer).pipe(stream);
    });
};

export const deletePPTFromCloudinary = async (publicId: string): Promise<void> => {
    configureCloudinary();
    await cloudinary.uploader.destroy(publicId, { resource_type: "raw", invalidate: true });
};
