import { apiFetch } from "./api";

const PPT_ENDPOINT = "/api/project-ppts";
const CONFIG_ENDPOINT = "/api/ppt-submission-config";

/* ---------- Submission configuration (timeline, format, rules) ---------- */

// GET /api/ppt-submission-config  (returns null until the admin creates it)
export const getAdminPPTConfig = () => {
  return apiFetch(CONFIG_ENDPOINT);
};

// PUT /api/ppt-submission-config  (create or update the single configuration)
export const saveAdminPPTConfig = (payload) => {
  return apiFetch(CONFIG_ENDPOINT, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
};

// PATCH /api/ppt-submission-config/status  ({ status: "OPEN" | "CLOSED" })
export const setAdminPPTStatus = (status) => {
  return apiFetch(`${CONFIG_ENDPOINT}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
};

/* ---------- Sample PPT format ---------- */

// POST /api/ppt-submission-config/sample  (multipart field name: "sample")
export const uploadAdminPPTSample = (file) => {
  const formData = new FormData();
  formData.append("sample", file);

  return apiFetch(`${CONFIG_ENDPOINT}/sample`, {
    method: "POST",
    body: formData,
  });
};

// DELETE /api/ppt-submission-config/sample
export const deleteAdminPPTSample = () => {
  return apiFetch(`${CONFIG_ENDPOINT}/sample`, { method: "DELETE" });
};

/* ---------- Monitoring student submissions ---------- */

// GET /api/project-ppts/admin/summary
// { counts, teamsNotSubmitted, pendingMentorReview, ... }
export const getAdminPPTSummary = () => {
  return apiFetch(`${PPT_ENDPOINT}/admin/summary`);
};

// GET /api/project-ppts/admin/all  (paginated, 100 per page at most)
// apiFetch only returns the "data" part of the response, so the pages are
// requested one after another until a short page is returned.
export const getAllAdminPPTs = async () => {
  const limit = 100;
  const maxPages = 50;
  const all = [];

  for (let page = 1; page <= maxPages; page += 1) {
    const rows = await apiFetch(
      `${PPT_ENDPOINT}/admin/all?page=${page}&limit=${limit}`
    );

    const list = Array.isArray(rows) ? rows : [];
    all.push(...list);

    if (list.length < limit) break;
  }

  return all;
};
