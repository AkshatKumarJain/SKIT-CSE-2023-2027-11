
import { apiFetch, ENDPOINTS } from "./api";

const PPT_ENDPOINT = "/api/project-ppts";

// Existing backend API: GET /api/project-ppts/my
export const getMyPPTs = () => {
  return apiFetch(`${PPT_ENDPOINT}/my`);
};

// Existing backend API: GET /api/project-ppts/:pptId
export const getPPTById = (pptId) => {
  return apiFetch(`${PPT_ENDPOINT}/${pptId}`);
};

// Existing backend API: POST /api/project-ppts/submit
export const submitOrRevisePPT = (applicationId, file) => {
  const formData = new FormData();

  formData.append("applicationId", applicationId);
  formData.append("ppt", file);

  return apiFetch(`${PPT_ENDPOINT}/submit`, {
    method: "POST",
    body: formData,
  });
};

// Proposed configuration API.
// This is not present in the backend code you shared yet.
export const getPPTConfig = () => {
  return apiFetch(`${PPT_ENDPOINT}/config`);
};

// Existing project application API.
export const getMyApplications = () => {
  return apiFetch(`${ENDPOINTS.applications}/my`);
};
