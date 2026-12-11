import { apiClient, secureDownload, withIdempotency } from "./client";

function cleanParams(params = {}) {
  const out = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      out[key] = typeof val === "string" ? val.trim() : val;
    }
  });
  return out;
}

export function listInvestigations({
  complaint_id,
  deviation_id,
  batch_id,
  status,
  site_id,
  page = 1,
  page_size = 20,
} = {}) {
  const params = cleanParams({
    complaint_id,
    deviation_id,
    batch_id,
    status,
    site_id,
    page,
    page_size,
  });
  return apiClient.get("/investigations", { params }).then((r) => r.data);
}

export function createInvestigation(payload) {
  return apiClient.post("/investigations", payload).then((r) => r.data);
}

export function getInvestigation(id) {
  return apiClient.get(`/investigations/${id}`).then((r) => r.data);
}

export function triggerRun(id, payload = {}) {
  return apiClient
    .post(`/investigations/${id}/runs`, payload, withIdempotency())
    .then((r) => r.data);
}

export function getRun(id, runId) {
  return apiClient.get(`/investigations/${id}/runs/${runId}`).then((r) => r.data);
}

export function retryRun(id, runId) {
  return apiClient.post(`/investigations/${id}/runs/${runId}/retry`).then((r) => r.data);
}

export function runComplianceChecks(id, payload = {}) {
  return apiClient
    .post(`/investigations/${id}/compliance-checks`, payload)
    .then((r) => r.data);
}

export function listComplianceChecks(id) {
  return apiClient.get(`/investigations/${id}/compliance-checks`).then((r) => r.data);
}

export function listEvidence(id) {
  return apiClient.get(`/investigations/${id}/evidence`).then((r) => r.data);
}

export function listHypotheses(id) {
  return apiClient.get(`/investigations/${id}/hypotheses`).then((r) => r.data);
}

export function decideHypothesis(hypothesisId, payload) {
  return apiClient.post(`/hypotheses/${hypothesisId}/decision`, payload).then((r) => r.data);
}

export function raiseDeviationFromCompliance(complianceResultId, classification) {
  const params = cleanParams({ classification });
  return apiClient
    .post(`/deviations/from-compliance-result/${complianceResultId}`, null, { params })
    .then((r) => r.data);
}

export function generateReport(id, payload = {}) {
  return apiClient.post(`/investigations/${id}/reports`, payload).then((r) => r.data);
}

export function listReports(id) {
  return apiClient.get(`/investigations/${id}/reports`).then((r) => r.data);
}

export function reviewReport(id, reportId, payload) {
  return apiClient
    .post(`/investigations/${id}/reports/${reportId}/review`, payload)
    .then((r) => r.data);
}

export function downloadReport(id, reportId, filename = "investigation-report.docx") {
  return secureDownload(`/investigations/${id}/reports/${reportId}/download`, filename);
}

export function reviewInvestigation(id, payload) {
  return apiClient.post(`/investigations/${id}/review`, payload).then((r) => r.data);
}

export const investigationsApi = {
  listInvestigations,
  createInvestigation,
  getInvestigation,
  triggerRun,
  getRun,
  retryRun,
  runComplianceChecks,
  listComplianceChecks,
  listEvidence,
  listHypotheses,
  decideHypothesis,
  raiseDeviationFromCompliance,
  generateReport,
  listReports,
  reviewReport,
  downloadReport,
  reviewInvestigation,
};
