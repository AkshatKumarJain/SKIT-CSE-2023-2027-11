import { apiFetch } from "./api";

const SRS_ENDPOINT = "/api/project-srs";
const CONFIG_ENDPOINT = "/api/srs-submission-config";

/* ---------- Submission configuration (enable upload, timeline, format) ---------- */

// GET /api/srs-submission-config  (returns null until the admin creates it)
export const getAdminSRSConfig = () => {
  return apiFetch(CONFIG_ENDPOINT);
};

// PUT /api/srs-submission-config  (create or update the single configuration)
export const saveAdminSRSConfig = (payload) => {
  return apiFetch(CONFIG_ENDPOINT, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
};

// PATCH /api/srs-submission-config/status  ({ status: "OPEN" | "CLOSED" })
// OPEN = team leaders can upload, CLOSED = uploads stopped for everyone.
export const setAdminSRSStatus = (status) => {
  return apiFetch(`${CONFIG_ENDPOINT}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
};

/* ---------- Sample SRS format ---------- */

// POST /api/srs-submission-config/sample  (multipart field name: "sample")
export const uploadAdminSRSSample = (file) => {
  const formData = new FormData();
  formData.append("sample", file);

  return apiFetch(`${CONFIG_ENDPOINT}/sample`, {
    method: "POST",
    body: formData,
  });
};

// DELETE /api/srs-submission-config/sample
export const deleteAdminSRSSample = () => {
  return apiFetch(`${CONFIG_ENDPOINT}/sample`, { method: "DELETE" });
};

/* ---------- Monitoring student submissions ---------- */

// GET /api/project-srs/admin/summary  ->  { counts, teamsNotSubmitted }
export const getAdminSRSSummary = () => {
  return apiFetch(`${SRS_ENDPOINT}/admin/summary`);
};

// GET /api/project-srs/admin/all  (paginated, 100 per page at most)
// apiFetch only returns the "data" part of the response, so the pages are
// requested one after another until a short page is returned.
export const getAllAdminSRS = async () => {
  const limit = 100;
  const maxPages = 50;
  const all = [];

  for (let page = 1; page <= maxPages; page += 1) {
    const rows = await apiFetch(
      `${SRS_ENDPOINT}/admin/all?page=${page}&limit=${limit}`
    );

    const list = Array.isArray(rows) ? rows : [];
    all.push(...list);

    if (list.length < limit) break;
  }

  return all;
};
