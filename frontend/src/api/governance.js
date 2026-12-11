import { API_BASE_URL, apiClient } from "./client";

function cleanParams(params = {}) {
  const out = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== "") {
      out[key] = val;
    }
  });
  return out;
}

// --- Notifications ---

export function listNotifications({ unread_only = false, page = 1, page_size = 20 } = {}) {
  const params = cleanParams({ unread_only, page, page_size });
  return apiClient.get("/notifications", { params }).then((r) => r.data);
}

export function getUnreadNotificationCount() {
  return apiClient.get("/notifications/unread-count").then((r) => r.data);
}

export function markNotificationRead(notificationId) {
  return apiClient.patch(`/notifications/${notificationId}/read`).then((r) => r.data);
}

/**
 * Parse a single raw SSE frame block into `{ id, event, data }` or null if comment/empty.
 */
function parseSseFrame(rawFrame) {
  const lines = rawFrame.split("\n");
  let id = null;
  let event = null;
  const dataLines = [];

  for (const line of lines) {
    if (!line || line.startsWith(":")) {
      continue;
    }
    const colonIdx = line.indexOf(":");
    const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
    const rawValue = colonIdx === -1 ? "" : line.slice(colonIdx + 1);
    const value = rawValue.startsWith(" ") ? rawValue.slice(1) : rawValue;

    if (field === "id") {
      id = value;
    } else if (field === "event") {
      event = value;
    } else if (field === "data") {
      dataLines.push(value);
    }
  }

  if (dataLines.length === 0 && id === null && event === null) {
    return null;
  }

  const rawData = dataLines.join("\n");
  let parsedData = rawData;
  if (rawData) {
    try {
      parsedData = JSON.parse(rawData);
    } catch {
      parsedData = rawData;
    }
  }

  return {
    id,
    event: event || "notification",
    data: parsedData,
  };
}

/**
 * Opens an authenticated Server-Sent Events stream for live notifications using fetch + ReadableStream.
 */
export async function openNotificationStream({
  accessToken,
  orgId,
  afterSeq = 0,
  onEvent,
  onStatus,
  onError,
  signal,
} = {}) {
  if (!accessToken) {
    const err = new Error("Authentication token is required to connect to the notification stream.");
    onStatus?.("error");
    onError?.(err);
    return;
  }

  const parsedSeq = Number.isFinite(Number(afterSeq)) && Number(afterSeq) >= 0 ? Math.floor(Number(afterSeq)) : 0;
  const url = `${API_BASE_URL}/api/v1/notifications/stream?after_seq=${encodeURIComponent(parsedSeq)}`;

  let reader = null;
  try {
    onStatus?.("connecting");
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "text/event-stream",
        Authorization: `Bearer ${accessToken}`,
        ...(orgId ? { "X-Organization-Id": orgId } : {}),
      },
      signal,
    });

    if (!response.ok) {
      let message = `Stream connection failed (${response.status})`;
      try {
        const body = await response.json();
        message = body?.message || body?.detail || message;
      } catch {
        // fallback to status message
      }
      throw new Error(message);
    }

    if (!response.body) {
      throw new Error("Streaming response body is not supported by this browser.");
    }

    onStatus?.("connected");

    reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n").replace(/\r/g, "\n");

      let sepIdx = buffer.indexOf("\n\n");
      while (sepIdx !== -1) {
        const rawFrame = buffer.slice(0, sepIdx);
        buffer = buffer.slice(sepIdx + 2);
        const frame = parseSseFrame(rawFrame);
        if (frame && frame.data !== "") {
          onEvent?.(frame);
        }
        sepIdx = buffer.indexOf("\n\n");
      }
    }

    buffer += decoder.decode().replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    if (buffer.trim()) {
      const trailingFrame = parseSseFrame(buffer.trimEnd());
      if (trailingFrame && trailingFrame.data !== "") {
        onEvent?.(trailingFrame);
      }
    }

    onStatus?.("disconnected");
  } catch (err) {
    if (err?.name === "AbortError" || signal?.aborted) {
      onStatus?.("disconnected");
      return;
    }
    onStatus?.("error");
    onError?.(err);
  } finally {
    if (reader) {
      try {
        await reader.cancel();
      } catch {
        // ignore cancel errors on closed streams
      }
    }
  }
}

// --- Audit Events ---

export function listAuditEvents({
  entity_type,
  entity_id,
  correlation_id,
  page = 1,
  page_size = 50,
} = {}) {
  const params = cleanParams({
    entity_type: entity_type ? String(entity_type).trim() : undefined,
    entity_id: entity_id ? String(entity_id).trim() : undefined,
    correlation_id: correlation_id ? String(correlation_id).trim() : undefined,
    page,
    page_size,
  });
  return apiClient.get("/audit-events", { params }).then((r) => r.data);
}
