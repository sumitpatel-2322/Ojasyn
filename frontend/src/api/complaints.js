import { apiClient, withIdempotency } from "./client";

function copilotHeaders(sessionToken, extra = {}) {
  const headers = { ...extra };
  if (sessionToken) {
    headers["X-Copilot-Session-Token"] = sessionToken;
  }
  return headers;
}

function cleanParams(params = {}) {
  const out = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== "") {
      out[key] = val;
    }
  });
  return out;
}

// --- Copilot ---

export function createSession(payload = {}, options = {}) {
  const config = {};
  if (options.skipOrgHeader) config.skipOrgHeader = true;
  if (options.skipAuth) config.skipAuth = true;
  return apiClient.post("/complaints/copilot/sessions", payload, config).then((r) => r.data);
}

export function getSession(sessionId, sessionToken, options = {}) {
  const config = {
    headers: copilotHeaders(sessionToken),
  };
  if (sessionToken) config.skipOrgHeader = true;
  if (options.skipAuth) config.skipAuth = true;
  return apiClient.get(`/complaints/copilot/sessions/${sessionId}`, config).then((r) => r.data);
}

export function sendMessage(sessionId, message, sessionToken, options = {}) {
  const config = {
    headers: copilotHeaders(sessionToken),
  };
  if (sessionToken) config.skipOrgHeader = true;
  if (options.skipAuth) config.skipAuth = true;
  return apiClient
    .post(`/complaints/copilot/sessions/${sessionId}/messages`, { message }, config)
    .then((r) => r.data);
}

export function submitSession(sessionId, payload = {}, sessionToken, options = {}) {
  const config = withIdempotency({
    headers: copilotHeaders(sessionToken),
  });
  if (sessionToken || options.skipOrgHeader) config.skipOrgHeader = true;
  if (options.skipAuth) config.skipAuth = true;
  return apiClient
    .post(`/complaints/copilot/sessions/${sessionId}/submit`, payload, config)
    .then((r) => r.data);
}

// --- Complaints ---

export function registerComplaint(payload, options = {}) {
  const config = withIdempotency();
  if (options.skipOrgHeader) config.skipOrgHeader = true;
  if (options.skipAuth) config.skipAuth = true;
  return apiClient.post("/complaints", payload, config).then((r) => r.data);
}

export function listComplaints({ status, severity, source_channel, page = 1, page_size = 20 } = {}) {
  // Backend accepts ONLY status, severity, source_channel, page, page_size
  const params = cleanParams({ status, severity, source_channel, page, page_size });
  return apiClient.get("/complaints", { params }).then((r) => r.data);
}

export function getComplaint(complaintId, trackingToken) {
  const config = trackingToken
    ? {
        headers: { "X-Tracking-Token": trackingToken },
        skipAuth: true,
        skipOrgHeader: true,
      }
    : {};
  return apiClient.get(`/complaints/${complaintId}`, config).then((r) => r.data);
}

export function updateComplaint(complaintId, payload) {
  return apiClient.patch(`/complaints/${complaintId}`, payload).then((r) => r.data);
}

export function uploadAttachment(
  complaintId,
  file,
  { caption, is_external_visible = true, trackingToken } = {}
) {
  const formData = new FormData();
  formData.append("file", file);
  if (caption !== undefined && caption !== null && String(caption).trim() !== "") {
    formData.append("caption", String(caption).trim());
  }
  formData.append("is_external_visible", String(Boolean(is_external_visible)));

  const config = {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  };
  if (trackingToken) {
    config.headers["X-Tracking-Token"] = trackingToken;
    config.skipAuth = true;
    config.skipOrgHeader = true;
  }
  return apiClient
    .post(`/complaints/${complaintId}/attachments`, formData, config)
    .then((r) => r.data);
}

export function assignComplaint(complaintId, payload) {
  return apiClient.post(`/complaints/${complaintId}/assign`, payload).then((r) => r.data);
}

export function triageComplaint(complaintId, payload) {
  return apiClient.post(`/complaints/${complaintId}/triage`, payload).then((r) => r.data);
}

export function resolveBatchCandidates(complaintId, payload) {
  return apiClient
    .post(`/complaints/${complaintId}/batch-candidates/resolve`, payload)
    .then((r) => r.data);
}

export function closeComplaint(complaintId, payload) {
  return apiClient.post(`/complaints/${complaintId}/close`, payload).then((r) => r.data);
}

// --- Communications ---

export function listCommunications(
  complaintId,
  { include_internal = true, page = 1, page_size = 50 } = {}
) {
  const params = cleanParams({ include_internal, page, page_size });
  return apiClient
    .get(`/complaints/${complaintId}/communications`, { params })
    .then((r) => r.data);
}

export function sendCommunication(complaintId, payload) {
  return apiClient
    .post(`/complaints/${complaintId}/communications`, payload)
    .then((r) => r.data);
}

export function sendAcknowledgement(complaintId, payload) {
  return apiClient
    .post(`/complaints/${complaintId}/acknowledgements`, payload)
    .then((r) => r.data);
}

export function sendInfoRequest(complaintId, payload) {
  return apiClient
    .post(`/complaints/${complaintId}/information-requests`, payload)
    .then((r) => r.data);
}

export function sendStatusUpdate(complaintId, payload) {
  return apiClient
    .post(`/complaints/${complaintId}/status-updates`, payload)
    .then((r) => r.data);
}

export function sendClosureMessage(complaintId, payload) {
  return apiClient
    .post(`/complaints/${complaintId}/closure-messages`, payload)
    .then((r) => r.data);
}

export function replyCommunication(complaintId, communicationId, payload) {
  return apiClient
    .post(`/complaints/${complaintId}/communications/${communicationId}/reply`, payload)
    .then((r) => r.data);
}

// --- Unrouted (Platform Super Admin) ---

export function listUnrouted({ page = 1, page_size = 20 } = {}) {
  return apiClient
    .get("/complaints/unrouted", { params: cleanParams({ page, page_size }), skipOrgHeader: true })
    .then((r) => r.data);
}

export function routeComplaint(complaintId, payload) {
  return apiClient
    .post(`/complaints/${complaintId}/route`, payload, { skipOrgHeader: true })
    .then((r) => r.data);
}

// --- Linked Records & Lookups ---

export function listInvestigations({ complaint_id, page = 1, page_size = 50 } = {}) {
  return apiClient
    .get("/investigations", { params: cleanParams({ complaint_id, page, page_size }) })
    .then((r) => r.data);
}

export function openInvestigation(payload) {
  return apiClient.post("/investigations", payload).then((r) => r.data);
}

export function listDeviations({ complaint_id, page = 1, page_size = 50 } = {}) {
  return apiClient
    .get("/deviations", { params: cleanParams({ complaint_id, page, page_size }) })
    .then((r) => r.data);
}

export function listCapas({ complaint_id, page = 1, page_size = 50 } = {}) {
  return apiClient
    .get("/capas", { params: cleanParams({ complaint_id, page, page_size }) })
    .then((r) => r.data);
}

export function searchBatches({ q, page = 1, page_size = 20 } = {}) {
  return apiClient
    .get("/batches", { params: cleanParams({ q, page, page_size }) })
    .then((r) => r.data);
}

export function listMemberships(orgId, { status = "ACTIVE", page = 1, page_size = 100 } = {}) {
  return apiClient
    .get(`/organizations/${orgId}/memberships`, {
      params: cleanParams({ status, page, page_size }),
    })
    .then((r) => r.data);
}

// --- Email Intake ---

export function listConnections({ is_active, page = 1, page_size = 20 } = {}) {
  const params = cleanParams({ page, page_size });
  if (typeof is_active === "boolean") {
    params.is_active = is_active;
  }
  return apiClient.get("/email-intake/connections", { params }).then((r) => r.data);
}

export function createConnection(payload) {
  return apiClient.post("/email-intake/connections", payload).then((r) => r.data);
}

export function updateConnection(connectionId, payload) {
  return apiClient.patch(`/email-intake/connections/${connectionId}`, payload).then((r) => r.data);
}

export function syncConnection(connectionId, limit = 50) {
  return apiClient
    .post(`/email-intake/connections/${connectionId}/sync`, null, {
      params: cleanParams({ limit }),
    })
    .then((r) => r.data);
}

export function listInbound({ triage_status, email_connection_id, page = 1, page_size = 20 } = {}) {
  return apiClient
    .get("/email-intake/inbound", {
      params: cleanParams({ triage_status, email_connection_id, page, page_size }),
    })
    .then((r) => r.data);
}

export function getInbound(inboundEmailId) {
  return apiClient.get(`/email-intake/inbound/${inboundEmailId}`).then((r) => r.data);
}

export function listTriageQueue({ email_connection_id, page = 1, page_size = 20 } = {}) {
  return apiClient
    .get("/email-intake/triage-queue", {
      params: cleanParams({ email_connection_id, page, page_size }),
    })
    .then((r) => r.data);
}

export function triageInbound(inboundEmailId, payload) {
  return apiClient
    .post(`/email-intake/inbound/${inboundEmailId}/triage`, payload)
    .then((r) => r.data);
}

export const complaintsApi = {
  // Legacy-compatible aliases
  list: listComplaints,
  get: getComplaint,
  register: registerComplaint,
  // Full surface
  createSession,
  getSession,
  sendMessage,
  submitSession,
  registerComplaint,
  listComplaints,
  getComplaint,
  updateComplaint,
  uploadAttachment,
  assignComplaint,
  triageComplaint,
  resolveBatchCandidates,
  closeComplaint,
  listCommunications,
  sendCommunication,
  sendAcknowledgement,
  sendInfoRequest,
  sendStatusUpdate,
  sendClosureMessage,
  replyCommunication,
  listUnrouted,
  routeComplaint,
  listInvestigations,
  openInvestigation,
  listDeviations,
  listCapas,
  searchBatches,
  listMemberships,
  listConnections,
  createConnection,
  updateConnection,
  syncConnection,
  listInbound,
  getInbound,
  listTriageQueue,
  triageInbound,
};
