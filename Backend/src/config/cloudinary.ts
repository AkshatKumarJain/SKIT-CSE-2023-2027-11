import { v2 as cloudinary } from "cloudinary";
import fs from "fs"
import "dotenv/config.js"

cloudinary.config({ 
        cloud_name: process.env.CLOUD_NAME!, 
        api_key: process.env.API_KEY!, 
        api_secret: process.env.API_SECRET!
        });

type SupportedResourceType = "auto" | "image" | "video" | "raw";
type DeliveryType = "upload" | "authenticated" | "private";

const removeLocalFile = (localFilePath: string) => {
    if (fs.existsSync(localFilePath)) {
        fs.unlinkSync(localFilePath);
    }
};

export const uploadOnCloudinary = async (
    localFilePath: string,
    options: {
        resourceType?: SupportedResourceType;
        folder?: string;
        publicId?: string;
        type?: DeliveryType;
    } = {}
) => {
    try {
        if(!localFilePath) return null;

        const { resourceType = "auto", folder, publicId, type } = options;
        const uploadOptions: {
            resource_type: SupportedResourceType;
            folder?: string;
            public_id?: string;
            type?: DeliveryType;
        } = {
            resource_type: resourceType
        };

        if (folder) {
            uploadOptions.folder = folder;
        }

        if (publicId) {
            uploadOptions.public_id = publicId;
        }

        if (type) {
            uploadOptions.type = type;
        }

        const response = await cloudinary.uploader.upload(localFilePath, {
            ...uploadOptions
        });

        removeLocalFile(localFilePath);

        console.log("File uploaded successfully ", response);
        return response;
    } catch (error) {
        removeLocalFile(localFilePath);
        console.error("Cloudinary upload error:", error instanceof Error ? error.message : error);
        return null;
    }
}

/** Delete a previously uploaded Cloudinary asset using the same shared configuration. */
export const deleteFromCloudinary = async (
    publicId: string,
    resourceType: SupportedResourceType = "image",
    type: DeliveryType = "upload",
) => {
    if (!publicId) return null;
    return cloudinary.uploader.destroy(publicId, {
        resource_type: resourceType,
        type,
        invalidate: true,
    });
};

/** Build a signed URL for an asset uploaded with type "authenticated" or "private". */
export const getSignedCloudinaryUrl = (
    publicId: string,
    resourceType: SupportedResourceType = "raw",
    type: DeliveryType = "authenticated",
) =>
    cloudinary.url(publicId, {
        resource_type: resourceType,
        type,
        sign_url: true,
        secure: true,
    });
