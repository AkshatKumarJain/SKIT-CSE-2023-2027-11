import path from "path";
import { randomUUID } from "crypto";
import { uploadOnCloudinary, deleteFromCloudinary, getSignedCloudinaryUrl } from "../../config/cloudinary";

export interface CloudinarySRSUpload {
    secureUrl: string;
    publicId: string;
}

export const uploadSRSToCloudinary = async (
    localFilePath: string,
    originalName: string,
    folder: string = "project-srs",
): Promise<CloudinarySRSUpload> => {
    const extension = path.extname(originalName).toLowerCase();
    const safeBase =
        path
            .basename(originalName, extension)
            .replace(/[^a-zA-Z0-9_-]/g, "-")
            .replace(/-+/g, "-")
            .slice(0, 60) || "srs";

    // Cloudinary raw assets should retain the original file extension in public_id.
    const publicId = `${Date.now()}-${randomUUID()}-${safeBase}${extension}`;
    const result = await uploadOnCloudinary(localFilePath, {
        resourceType: "raw",
        folder,
        publicId,
        type: "authenticated", // not publicly readable; served via signed URLs
    });

    if (!result?.secure_url || !result?.public_id) {
        throw new Error("Cloudinary SRS upload failed. Check CLOUD_NAME, API_KEY and API_SECRET.");
    }

    return { secureUrl: result.secure_url, publicId: result.public_id };
};

export const deleteSRSFromCloudinary = async (publicId: string): Promise<void> => {
    await deleteFromCloudinary(publicId, "raw", "authenticated");
};

/** Signed URL for a stored SRS file (the raw secure_url is not accessible). */
export const getSignedSRSUrl = (publicId: string): string =>
    getSignedCloudinaryUrl(publicId, "raw", "authenticated");
