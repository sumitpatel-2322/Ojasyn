import axios from "axios";

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"
).replace(/\/$/, "");

export const DEFAULT_ORGANIZATION_ID =
  import.meta.env.VITE_DEFAULT_ORGANIZATION_ID || "";

const ERROR_CODE_MESSAGES = {
  OPTIMISTIC_LOCK_CONFLICT:
    "This record was updated by someone else. Please reload to get the latest version.",
  INVALID_STATE_TRANSITION:
    "This action is not valid for the record's current status.",
  INSUFFICIENT_PERMISSION:
    "You do not have permission to perform this action.",
  PLATFORM_PERMISSION_DENIED:
    "Platform administrator permission is required for this action.",
  MAKER_CHECKER_VIOLATION:
    "Maker-checker policy blocks approving or verifying your own work.",
  SELF_APPROVAL_BLOCKED:
    "Self-approval is not permitted for this quality action.",
  SITE_SCOPE_DENIED:
    "Your access is not scoped to the site associated with this record.",
  SITE_ACCESS_DENIED:
    "Your access is not scoped to the site associated with this record.",
  TENANT_HEADER_REQUIRED:
    "Please select an active organization from the top bar first.",
  TENANT_HEADER_MISMATCH:
    "Selected organization does not match the target resource.",
  TENANT_MEMBERSHIP_DENIED:
    "You do not have an active membership in the selected organization.",
  COPILOT_INCOMPLETE_DRAFT:
    "Please fill in all mandatory complaint fields before submitting.",
  OPEN_MANDATORY_CAPAS_EXIST:
    "Cannot close complaint while mandatory CAPAs remain open.",
  OPEN_MANDATORY_DEVIATIONS_EXIST:
    "Cannot close complaint while mandatory deviations remain open.",
  IDEMPOTENCY_CONFLICT:
    "Duplicate submission detected with different data. Start a fresh submission.",
  PAYLOAD_TOO_LARGE:
    "File exceeds the maximum allowed upload size (10 MB).",
  UNSUPPORTED_MEDIA_TYPE:
    "Unsupported file type. Allowed formats: PDF, JPEG, PNG, TIFF.",
  MIME_SPOOFING_DETECTED:
    "File content does not match its declared file type.",
  DOCUMENT_NOT_CLEAN:
    "Document is still pending security scan or was quarantined.",
  EMAIL_EXISTS: "An account with this email address already exists.",
  INVITATION_EMAIL_MISMATCH:
    "Signed-in email does not match the email on this invitation.",
  RATE_LIMIT_EXCEEDED:
    "Too many requests. Please wait a moment and try again.",
};

export function newIdempotencyKey() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function withIdempotency(config = {}) {
  return {
    ...config,
    headers: {
      ...(config.headers || {}),
      "Idempotency-Key": newIdempotencyKey(),
    },
  };
}

export function parseApiError(err) {
  if (!err) {
    return {
      error_code: "UNKNOWN_ERROR",
      message: "An unexpected error occurred.",
      details: null,
      correlation_id: null,
      status: 0,
    };
  }
  if (err.isParsedApiError) return err;

  const status = err.response?.status || 0;
  const data = err.response?.data;

  if (data && typeof data === "object" && data.error_code) {
    const mapped = ERROR_CODE_MESSAGES[data.error_code];
    return {
      isParsedApiError: true,
      error_code: data.error_code,
      message: data.message || mapped || "Request failed.",
      friendlyMessage: mapped || data.message || "Request failed.",
      details: data.details ?? null,
      correlation_id: data.correlation_id || null,
      status,
    };
  }

  if (data && typeof data === "object" && data.detail) {
    const detailMsg = Array.isArray(data.detail)
      ? data.detail.map((d) => `${d.loc?.slice(-1)[0] || "field"}: ${d.msg}`).join("; ")
      : String(data.detail);
    return {
      isParsedApiError: true,
      error_code: status === 422 ? "REQUEST_VALIDATION_ERROR" : `HTTP_${status}`,
      message: detailMsg,
      friendlyMessage: detailMsg,
      details: data.detail,
      correlation_id: null,
      status,
    };
  }

  const fallbackMsg =
    status === 0
      ? "Cannot reach the Ojasyn API server. Ensure the backend is running."
      : err.message || `Request failed (${status}).`;

  return {
    isParsedApiError: true,
    error_code: status === 0 ? "NETWORK_ERROR" : `HTTP_${status}`,
    message: fallbackMsg,
    friendlyMessage: fallbackMsg,
    details: null,
    correlation_id: null,
    status,
  };
}

export const apiClient = axios.create({
  baseURL: `${API_BASE_URL}/api/v1`,
  timeout: 30000,
});

let authBridge = {
  getState: () => ({}),
  onRefreshed: () => {},
  onAuthError: () => {},
};

export function setAuthBridge(bridge) {
  authBridge = { ...authBridge, ...bridge };
}

let refreshPromise = null;

function isIdempotentMethod(method) {
  const m = String(method || "get").toLowerCase();
  return m === "get" || m === "head" || m === "options" || m === "put" || m === "delete";
}

function hasIdempotencyHeader(headers) {
  if (!headers) return false;
  return Boolean(headers["Idempotency-Key"] || headers["idempotency-key"]);
}

apiClient.interceptors.request.use((config) => {
  const state = authBridge.getState() || {};
  const headers = config.headers || {};

  if (!config.skipAuth && state.accessToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${state.accessToken}`;
  }

  if (
    !config.skipOrgHeader &&
    state.activeOrgId &&
    !headers["X-Organization-Id"] &&
    !headers["x-organization-id"]
  ) {
    headers["X-Organization-Id"] = state.activeOrgId;
  }

  config.headers = headers;
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config || {};
    const status = error.response?.status;
    const url = String(originalRequest.url || "");

    const isAuthEndpoint =
      url.includes("/auth/login") ||
      url.includes("/auth/refresh") ||
      url.includes("/auth/register") ||
      url.includes("/auth/verify-email");

    if (status === 401 && !isAuthEndpoint && !originalRequest._retried && !originalRequest.skipAuth) {
      const state = authBridge.getState() || {};
      if (!state.refreshToken) {
        authBridge.onAuthError();
        return Promise.reject(parseApiError(error));
      }

      try {
        if (!refreshPromise) {
          refreshPromise = axios
            .post(`${API_BASE_URL}/api/v1/auth/refresh`, {
              refresh_token: state.refreshToken,
            })
            .then((res) => {
              authBridge.onRefreshed(res.data);
              return res.data;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }

        const refreshed = await refreshPromise;
        const canRetry =
          isIdempotentMethod(originalRequest.method) ||
          hasIdempotencyHeader(originalRequest.headers);

        if (!canRetry) {
          return Promise.reject({
            isParsedApiError: true,
            error_code: "SESSION_REFRESHED_RETRY",
            message: "Your session was refreshed. Please click submit again to complete this action.",
            friendlyMessage:
              "Your session was refreshed. Please click submit again to complete this action.",
            details: null,
            correlation_id: null,
            status: 401,
          });
        }

        originalRequest._retried = true;
        originalRequest.headers = {
          ...(originalRequest.headers || {}),
          Authorization: `Bearer ${refreshed.access_token}`,
        };
        return apiClient(originalRequest);
      } catch (refreshErr) {
        authBridge.onAuthError();
        return Promise.reject(parseApiError(refreshErr));
      }
    }

    return Promise.reject(parseApiError(error));
  }
);

export async function secureDownload(path, filename = "download") {
  const normalized = path.startsWith("/api/v1") ? path.replace(/^\/api\/v1/, "") : path;
  const response = await apiClient.get(normalized, { responseType: "blob" });
  const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement("a");
  link.href = blobUrl;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);
}
