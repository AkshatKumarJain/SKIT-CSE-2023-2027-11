import { apiFetch } from "./api";

const TRACKING_ENDPOINT = "/api/project-tracking";

// GET /api/project-tracking/my  (student dashboard)
// One entry per live project of the student's team: where the SRS / PPT stand,
// what happens next, and the full list of updates (timeline).
export async function getMyProjectProgress() {
  const response = await apiFetch(`${TRACKING_ENDPOINT}/my`);

  return Array.isArray(response) ? response : [];
}

// GET /api/project-tracking/applications/:applicationId
// Used when a mentor, lab faculty, admin or team member opens one project.
export function getProjectProgress(applicationId) {
  return apiFetch(`${TRACKING_ENDPOINT}/applications/${applicationId}`);
}
