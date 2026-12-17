import { apiFetch, ENDPOINTS } from "./api";

export function getAllApplications() {
  return apiFetch(`${ENDPOINTS.applications}/admin`).then((list) =>
    Array.isArray(list) ? list : []
  );
}

export function submitAdminDecision(applicationId, stage, approved, comment) {
  let action;

  if (stage === "ADMIN_REVIEW") {
    action = "admin-approval";
  } else if (stage === "ADMIN_FINAL_REVIEW") {
    action = "final-admin-approval";
  } else {
    throw new Error("Invalid admin approval stage");
  }

  const body = { approved };

  if (comment?.trim()) {
    body.comment = comment.trim();

    if (!approved) {
      body.rejectionReason = comment.trim();
    }
  }

  return apiFetch(
    `${ENDPOINTS.applications}/${applicationId}/${action}`,
    {
      method: "PATCH",
      body: JSON.stringify(body),
    }
  );
}