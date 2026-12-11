
import { apiFetch, ENDPOINTS } from "./api";

function mapPhase(raw) {
  return {
    id: raw._id,
    phase: raw.phase,
    startDate: raw.startDate,
    endDate: raw.endDate,
    isActive: raw.isActive
  };
}

export function getSelectionPhases() {
  return apiFetch(ENDPOINTS.selections).then((list) =>
    (list || []).map(mapPhase)
  );
}

export function createSelectionPhase(payload) {
  return apiFetch(ENDPOINTS.selections, {
    method: "POST",
    body: JSON.stringify(payload)
  }).then(mapPhase);
}

export function updateSelectionPhase(phaseId, payload, confirmShorten = false) {
  return apiFetch(`${ENDPOINTS.selections}/${phaseId}`, {
    method: "PATCH",
    body: JSON.stringify({
      ...payload,
      ...(confirmShorten ? { confirmShorten: true } : {})
    })
  }).then(mapPhase);
}
