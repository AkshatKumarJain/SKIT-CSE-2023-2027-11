import { apiFetch } from "./api";

const PPT_ENDPOINT = "/api/project-ppts";

// GET /api/project-ppts/mentor
// PPTs of the mentor's own projects that are waiting for the mentor's review.
export async function getMentorPPTQueue() {
  const response = await apiFetch(`${PPT_ENDPOINT}/mentor`);

  return Array.isArray(response) ? response : [];
}

// PATCH /api/project-ppts/:pptId/mentor-review
//   approved: true  -> the PPT goes to the lab faculty
//   approved: false -> sent back to the team for a revised version (comment required)
export function submitMentorPPTReview(pptId, { approved, comment, versionNumber }) {
  return apiFetch(`${PPT_ENDPOINT}/${pptId}/mentor-review`, {
    method: "PATCH",
    body: JSON.stringify({ approved, comment, versionNumber }),
  });
}
