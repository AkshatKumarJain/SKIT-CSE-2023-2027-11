import path from "path";
import { randomUUID } from "crypto";
import { uploadOnCloudinary, deleteFromCloudinary, getSignedCloudinaryUrl } from "../../config/cloudinary";

export interface CloudinaryPPTUpload {
    secureUrl: string;
    publicId: string;
}

export const uploadPPTToCloudinary = async (
    localFilePath: string,
    originalName: string,
    folder: string = "project-ppts",
): Promise<CloudinaryPPTUpload> => {
    const extension = path.extname(originalName).toLowerCase();
    const safeBase = path
        .basename(originalName, extension)
        .replace(/[^a-zA-Z0-9_-]/g, "-")
        .replace(/-+/g, "-")
        .slice(0, 60) || "presentation";

    // Cloudinary raw assets should retain the original file extension in public_id.
    const publicId = `${Date.now()}-${randomUUID()}-${safeBase}${extension}`;
    const result = await uploadOnCloudinary(localFilePath, {
        resourceType: "raw",
        folder,
        publicId,
        type: "authenticated", // not publicly readable; served via signed URLs
    });

    if (!result?.secure_url || !result?.public_id) {
        throw new Error("Cloudinary PPT upload failed. Check CLOUD_NAME, API_KEY and API_SECRET.");
    }

    return { secureUrl: result.secure_url, publicId: result.public_id };
};

export const deletePPTFromCloudinary = async (publicId: string): Promise<void> => {
    await deleteFromCloudinary(publicId, "raw", "authenticated");
};

/** Signed, time-independent URL for a stored PPT (the raw secure_url is not accessible). */
export const getSignedPPTUrl = (publicId: string): string =>
    getSignedCloudinaryUrl(publicId, "raw", "authenticated");
