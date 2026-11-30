import { v2 as cloudinary } from "cloudinary";
import "../../config/cloudinary"; 
import path from "path";
import { randomUUID } from "crypto";

export interface CloudinaryPPTUpload {
    secureUrl: string;
    publicId: string;
}

export const uploadPPTToCloudinary = async (localFilePath: string): Promise<CloudinaryPPTUpload> => {
    const extension = path.extname(localFilePath).toLowerCase();
    const baseName = path.basename(localFilePath, extension)
        .replace(/[^a-zA-Z0-9_-]/g, "-")
        .slice(0, 60) || "presentation";
    const publicId = `project-ppts/${Date.now()}-${randomUUID()}-${baseName}${extension}`;

    const result = await cloudinary.uploader.upload(localFilePath, {
        resource_type: "raw",
        public_id: publicId,
        overwrite: false,
        use_filename: false,
    });

    if (!result?.secure_url || !result?.public_id) {
        throw new Error("Cloudinary did not return a valid PPT upload result");
    }

    return { secureUrl: result.secure_url, publicId: result.public_id };
};

export const deletePPTFromCloudinary = async (publicId: string): Promise<void> => {
    if (!publicId) return;
    const result = await cloudinary.uploader.destroy(publicId, {
        resource_type: "raw",
        invalidate: true,
    });
    if (result?.result !== "ok" && result?.result !== "not found") {
        throw new Error(`Cloudinary PPT deletion failed: ${result?.result ?? "unknown result"}`);
    }
};
