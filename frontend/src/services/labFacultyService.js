import { apiFetch } from "./api";

const LAB_ENDPOINT = "/api/lab-faculty";
const PPT_ENDPOINT = "/api/project-ppts";

/* ---------- Teacher roles (used by the sidebar) ---------- */

// The roles cache is tied to the logged-in user, so a different teacher
// signing in on the same browser never sees someone else's menu.
let rolesCache = { userId: null, value: null };

function getCurrentUserId() {
  try {
    const token = localStorage.getItem("accessToken");

    if (!token) return null;

    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))
    );

    return payload.userId || null;
  } catch {
    return null;
  }
}

export function getCachedTeacherRoles() {
  const userId = getCurrentUserId();

  return userId && rolesCache.userId === userId ? rolesCache.value : null;
}

// GET /api/lab-faculty/me
// { isMentor, isLabFaculty, labScope: "NONE" | "ASSIGNED" | "ALL", sections }
export async function fetchTeacherRoles() {
  const value = await apiFetch(`${LAB_ENDPOINT}/me`);

  rolesCache = { userId: getCurrentUserId(), value };

  return value;
}

/* ---------- Lab faculty: sections and students ---------- */

// GET /api/lab-faculty/me/sections
export async function getMyLabSections() {
  const response = await apiFetch(`${LAB_ENDPOINT}/me/sections`);

  return Array.isArray(response) ? response : [];
}

// GET /api/lab-faculty/me/sections/students?department=&semester=&section=
export function getLabSectionStudents({ department, semester, section }) {
  const params = new URLSearchParams({ department, semester, section });

  return apiFetch(`${LAB_ENDPOINT}/me/sections/students?${params.toString()}`);
}

/* ---------- Lab faculty: PPT review (Lab Coordinator stage) ---------- */

// GET /api/project-ppts/coordinator  (only PPTs of the assigned sections)
export async function getCoordinatorPPTQueue() {
  const response = await apiFetch(`${PPT_ENDPOINT}/coordinator`);

  return Array.isArray(response) ? response : [];
}

// PATCH /api/project-ppts/:pptId/coordinator-review
export function submitCoordinatorReview(pptId, { approved, comment, versionNumber }) {
  return apiFetch(`${PPT_ENDPOINT}/${pptId}/coordinator-review`, {
    method: "PATCH",
    body: JSON.stringify({ approved, comment, versionNumber }),
  });
}
