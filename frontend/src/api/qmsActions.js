import { apiClient } from "./client";

function cleanParams(params = {}) {
  const out = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== "") {
      out[key] = val;
    }
  });
  return out;
}

// --- Deviations ---

export function listDeviations({
  status,
  classification,
  source_type,
  complaint_id,
  investigation_id,
  batch_id,
  site_id,
  page = 1,
  page_size = 20,
} = {}) {
  const params = cleanParams({
    status,
    classification,
    source_type,
    complaint_id,
    investigation_id,
    batch_id,
    site_id,
    page,
    page_size,
  });
  return apiClient.get("/deviations", { params }).then((r) => r.data);
}

export function createDeviation(payload) {
  return apiClient.post("/deviations", payload).then((r) => r.data);
}

export function getDeviation(deviationId) {
  return apiClient.get(`/deviations/${deviationId}`).then((r) => r.data);
}

export function updateDeviation(deviationId, payload) {
  return apiClient.patch(`/deviations/${deviationId}`, payload).then((r) => r.data);
}

export function submitDeviationReview(deviationId, payload) {
  return apiClient.post(`/deviations/${deviationId}/submit-review`, payload).then((r) => r.data);
}

export function closeDeviation(deviationId, payload) {
  return apiClient.post(`/deviations/${deviationId}/close`, payload).then((r) => r.data);
}

// --- CAPA ---

export function listCapas({
  status,
  capa_type,
  source_type,
  severity,
  complaint_id,
  investigation_id,
  deviation_id,
  site_id,
  owner_membership_id,
  page = 1,
  page_size = 20,
} = {}) {
  const params = cleanParams({
    status,
    capa_type,
    source_type,
    severity,
    complaint_id,
    investigation_id,
    deviation_id,
    site_id,
    owner_membership_id,
    page,
    page_size,
  });
  return apiClient.get("/capas", { params }).then((r) => r.data);
}

export function createCapa(payload) {
  return apiClient.post("/capas", payload).then((r) => r.data);
}

export function getCapa(capaId) {
  return apiClient.get(`/capas/${capaId}`).then((r) => r.data);
}

export function updateCapa(capaId, payload) {
  return apiClient.patch(`/capas/${capaId}`, payload).then((r) => r.data);
}

export function openCapa(capaId, payload) {
  return apiClient.post(`/capas/${capaId}/open`, payload).then((r) => r.data);
}

export function addCapaAction(capaId, payload) {
  return apiClient.post(`/capas/${capaId}/actions`, payload).then((r) => r.data);
}

export function updateCapaAction(capaId, actionId, payload) {
  return apiClient.patch(`/capas/${capaId}/actions/${actionId}`, payload).then((r) => r.data);
}

export function completeCapaAction(capaId, actionId, payload) {
  return apiClient
    .post(`/capas/${capaId}/actions/${actionId}/complete`, payload)
    .then((r) => r.data);
}

export function submitCapaEffectiveness(capaId, payload) {
  return apiClient.post(`/capas/${capaId}/submit-effectiveness`, payload).then((r) => r.data);
}

export function createEffectivenessCheck(capaId, payload) {
  return apiClient.post(`/capas/${capaId}/effectiveness-checks`, payload).then((r) => r.data);
}

export function recordEffectivenessCheck(capaId, checkId, payload) {
  return apiClient
    .post(`/capas/${capaId}/effectiveness-checks/${checkId}/record`, payload)
    .then((r) => r.data);
}

export function closeCapa(capaId, payload) {
  return apiClient.post(`/capas/${capaId}/close`, payload).then((r) => r.data);
}

export function checkOverdueCapas() {
  return apiClient.post("/capas/check-overdue").then((r) => r.data);
}

// --- Lookups ---

export function listActiveMemberships(orgId, { page = 1, page_size = 100 } = {}) {
  return apiClient
    .get(`/organizations/${orgId}/memberships`, {
      params: cleanParams({ status: "ACTIVE", page, page_size }),
    })
    .then((r) => r.data);
}
