import { apiFetch, ENDPOINTS } from "./api";
import { getUserRole } from "./auth";

export async function getMyProfile() {
    const role = getUserRole();

    if (role === "student") {
        return apiFetch(ENDPOINTS.studentProfile);
    }

    if (role === "teacher") {
        return apiFetch(ENDPOINTS.teacherProfile);
    }

    if (role === "admin") {
        return apiFetch(ENDPOINTS.adminProfile);
    }

    throw new Error("Profile is not available for this role.");
}

export function setMySection(section) {
    return apiFetch(`${ENDPOINTS.studentProfile}/section`, {
        method: "PATCH",
        body: JSON.stringify({ section }),
    });
}

export async function updateMyProfile({ phoneNo, imageFile }) {
    const formData = new FormData();

    if (phoneNo) {
        formData.append("phoneNo", phoneNo);
    }

    if (imageFile) {
        formData.append("file", imageFile);
    }

    return apiFetch("/api/user/updateProfile", {
        method: "PUT",
        body: formData,
    });
}
