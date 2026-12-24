import { apiFetch } from "./api";

const SRS_ENDPOINT = "/api/project-srs";
const CONFIG_ENDPOINT = "/api/srs-submission-config";

export const getMySRSOverview = () => {
  return apiFetch(`${SRS_ENDPOINT}/my/overview`);
};

export const submitOrReviseSRS = (applicationId, file) => {
  const formData = new FormData();

  formData.append("applicationId", applicationId);
  formData.append("srs", file);

  return apiFetch(`${SRS_ENDPOINT}/submit`, {
    method: "POST",
    body: formData,
  });
};

// GET /api/srs-submission-config
export const getSRSSubmissionConfig = () => {
  return apiFetch(CONFIG_ENDPOINT);
};


// GET /api/project-srs/mentor  (SRS documents of the mentor's own projects)
export async function getMentorSRSQueue() {
  const response = await apiFetch(`${SRS_ENDPOINT}/mentor`);

  return Array.isArray(response) ? response : [];
}

// PATCH /api/project-srs/:srsId/mentor-review
export function submitMentorSRSReview(srsId, { approved, comment, versionNumber }) {
  return apiFetch(`${SRS_ENDPOINT}/${srsId}/mentor-review`, {
    method: "PATCH",
    body: JSON.stringify({ approved, comment, versionNumber }),
  });
}


// GET /api/project-srs/lab  (only SRS documents of the lab faculty's sections)
export async function getLabSRSQueue() {
  const response = await apiFetch(`${SRS_ENDPOINT}/lab`);

  return Array.isArray(response) ? response : [];
}

// PATCH /api/project-srs/:srsId/lab-review
export function submitLabSRSReview(srsId, { approved, comment, versionNumber }) {
  return apiFetch(`${SRS_ENDPOINT}/${srsId}/lab-review`, {
    method: "PATCH",
    body: JSON.stringify({ approved, comment, versionNumber }),
  });
}
