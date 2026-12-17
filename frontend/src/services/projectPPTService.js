import { apiFetch } from "./api";

const PPT_ENDPOINT = "/api/project-ppts";
const CONFIG_ENDPOINT = "/api/ppt-submission-config";

// GET /api/project-ppts/my/overview
// Everything the student PPT page needs in one call: submission rules, the
// team's approved projects, each project's PPT (or null), the logged-in
// student's role (LEADER / MEMBER) and whether they may upload right now.
export const getMyPPTOverview = () => {
  return apiFetch(`${PPT_ENDPOINT}/my/overview`);
};

// GET /api/project-ppts/my
export const getMyPPTs = () => {
  return apiFetch(`${PPT_ENDPOINT}/my`);
};

// GET /api/project-ppts/:pptId
export const getPPTById = (pptId) => {
  return apiFetch(`${PPT_ENDPOINT}/${pptId}`);
};

// POST /api/project-ppts/submit  (team leader only - enforced by the backend)
// Used for both the first upload and revisions after a mentor rejection.
export const submitOrRevisePPT = (applicationId, file) => {
  const formData = new FormData();

  formData.append("applicationId", applicationId);
  formData.append("ppt", file);

  return apiFetch(`${PPT_ENDPOINT}/submit`, {
    method: "POST",
    body: formData,
  });
};

// GET /api/ppt-submission-config
// Admin-defined timeline, allowed formats, size limit and sample format.
export const getPPTSubmissionConfig = () => {
  return apiFetch(CONFIG_ENDPOINT);
};
