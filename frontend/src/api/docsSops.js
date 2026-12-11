import { apiClient, secureDownload } from "./client";

function cleanParams(params = {}) {
  const out = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== "") {
      out[key] = val;
    }
  });
  return out;
}

// --- Permission-Safe Organization Lookups ---

export function listOrgSites(orgId, { page = 1, page_size = 50 } = {}) {
  return apiClient
    .get(`/organizations/${orgId}/sites`, { params: cleanParams({ page, page_size }) })
    .then((r) => r.data);
}

export function listOrgDepartments(orgId, { page = 1, page_size = 50 } = {}) {
  return apiClient
    .get(`/organizations/${orgId}/departments`, { params: cleanParams({ page, page_size }) })
    .then((r) => r.data);
}

// --- Document Vault & OCR Extraction ---

export function listDocuments({
  document_type,
  status,
  site_id,
  search,
  page = 1,
  page_size = 20,
} = {}) {
  const params = cleanParams({
    document_type,
    status,
    site_id,
    search,
    page,
    page_size,
  });
  return apiClient.get("/documents", { params }).then((r) => r.data);
}

export function uploadDocument(formData) {
  return apiClient
    .post("/documents", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data);
}

export function getDocument(documentId) {
  return apiClient.get(`/documents/${documentId}`).then((r) => r.data);
}

export function addDocumentVersion(documentId, formData) {
  return apiClient
    .post(`/documents/${documentId}/versions`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data);
}

export function downloadDocumentVersion(versionId, filename) {
  return secureDownload(`/document-versions/${versionId}/download`, filename);
}

export function triggerDocumentExtraction(versionId) {
  return apiClient.post(`/document-versions/${versionId}/extract`).then((r) => r.data);
}

export function getExtractionJob(jobId) {
  return apiClient.get(`/extraction-jobs/${jobId}`).then((r) => r.data);
}

// --- SOP Management & Historical Resolver ---

export function listSops({
  status,
  site_id,
  category,
  search,
  page = 1,
  page_size = 20,
} = {}) {
  const params = cleanParams({
    status,
    site_id,
    category,
    search,
    page,
    page_size,
  });
  return apiClient.get("/sops", { params }).then((r) => r.data);
}

export function createSop(payload) {
  return apiClient.post("/sops", payload).then((r) => r.data);
}

export function getSop(sopId) {
  return apiClient.get(`/sops/${sopId}`).then((r) => r.data);
}

export function updateSop(sopId, payload) {
  return apiClient.patch(`/sops/${sopId}`, payload).then((r) => r.data);
}

export function listSopRevisions(sopId) {
  return apiClient.get(`/sops/${sopId}/revisions`).then((r) => r.data);
}

export function createSopRevision(sopId, payload) {
  return apiClient.post(`/sops/${sopId}/revisions`, payload).then((r) => r.data);
}

export function submitSopRevisionReview(sopId, revisionId, payload) {
  return apiClient
    .post(`/sops/${sopId}/revisions/${revisionId}/submit-review`, payload)
    .then((r) => r.data);
}

export function approveSopRevision(sopId, revisionId, payload) {
  return apiClient
    .post(`/sops/${sopId}/revisions/${revisionId}/approve`, payload)
    .then((r) => r.data);
}

export function activateSopRevision(sopId, revisionId, payload) {
  return apiClient
    .post(`/sops/${sopId}/revisions/${revisionId}/activate`, payload)
    .then((r) => r.data);
}

export function addSopStep(sopId, revisionId, payload) {
  return apiClient
    .post(`/sops/${sopId}/revisions/${revisionId}/steps`, payload)
    .then((r) => r.data);
}

export function updateSopStep(sopId, revisionId, stepId, payload) {
  return apiClient
    .patch(`/sops/${sopId}/revisions/${revisionId}/steps/${stepId}`, payload)
    .then((r) => r.data);
}

export function resolveHistoricalSop({ sop_code, at, site_id } = {}) {
  const params = cleanParams({ sop_code, at, site_id });
  return apiClient.get("/sops/resolve", { params }).then((r) => r.data);
}

// --- Master Data ---

export function listReferenceValues(
  { category_code, active_only, page = 1, page_size = 50 } = {},
  { skipOrgHeader = false } = {}
) {
  const params = cleanParams({ category_code, active_only, page, page_size });
  return apiClient
    .get("/reference-values", { params, skipOrgHeader })
    .then((r) => r.data);
}

export function createReferenceValue(payload, { skipOrgHeader = false } = {}) {
  return apiClient
    .post("/reference-values", payload, { skipOrgHeader })
    .then((r) => r.data);
}

export function listUnitsOfMeasure(
  { dimension, active_only, page = 1, page_size = 50 } = {},
  { skipOrgHeader = false } = {}
) {
  const params = cleanParams({ dimension, active_only, page, page_size });
  return apiClient
    .get("/units-of-measure", { params, skipOrgHeader })
    .then((r) => r.data);
}

export function createUnitOfMeasure(payload, { skipOrgHeader = false } = {}) {
  return apiClient
    .post("/units-of-measure", payload, { skipOrgHeader })
    .then((r) => r.data);
}
