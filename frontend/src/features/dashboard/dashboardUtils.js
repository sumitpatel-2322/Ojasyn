import { apiClient, parseApiError } from "../../api/client";

export function formatDate(value) {
  if (!value) return "—";
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
    });
  } catch {
    return String(value);
  }
}

export function formatDateTime(value) {
  if (!value) return "—";
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(value);
  }
}

export function shortId(value) {
  if (!value) return "—";
  const str = String(value);
  return str.length > 10 ? `${str.slice(0, 8)}…` : str;
}

export function pct(part, total) {
  if (!total || total <= 0 || !part || part <= 0) return 0;
  return Math.min(100, Math.round((part / total) * 100));
}

export function exportCsv(filename, headers, rows) {
  const csvLines = [headers, ...rows].map((row) =>
    row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")
  );
  const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * Safe GET wrapper returning `{ ok, data, forbidden, error }`.
 * Handles 403/permission-missing gracefully without throwing.
 */
export async function safeGet(url, config = {}) {
  try {
    const res = await apiClient.get(url, config);
    return { ok: true, data: res.data, forbidden: false, error: null };
  } catch (err) {
    const parsed = parseApiError(err);
    const forbidden =
      parsed.status === 403 ||
      parsed.error_code === "INSUFFICIENT_PERMISSION" ||
      parsed.error_code === "SITE_SCOPE_DENIED" ||
      parsed.error_code === "TENANT_MEMBERSHIP_DENIED";
    return { ok: false, data: null, forbidden, error: parsed };
  }
}

/**
 * Fetches `Page.total` from a paginated `/api/v1` list endpoint using `page_size=1`.
 */
export async function fetchPageTotal(url, params = {}) {
  const result = await safeGet(url, {
    params: { ...params, page: 1, page_size: 1 },
  });
  if (!result.ok) {
    return { ...result, total: null };
  }
  return {
    ...result,
    total: typeof result.data?.total === "number" ? result.data.total : 0,
  };
}

/**
 * Builds a CSS conic-gradient string from segments `[{ value, color }]`.
 */
export function buildConicGradient(segments = [], emptyColor = "var(--c-29334b)") {
  const total = segments.reduce((sum, s) => sum + Math.max(0, Number(s.value) || 0), 0);
  if (total <= 0) {
    return `conic-gradient(${emptyColor} 0% 100%)`;
  }
  let acc = 0;
  const stops = segments
    .filter((s) => (Number(s.value) || 0) > 0)
    .map((s) => {
      const start = acc;
      acc += (Number(s.value) / total) * 100;
      return `${s.color} ${start.toFixed(2)}% ${acc.toFixed(2)}%`;
    });
  return `conic-gradient(${stops.join(", ")})`;
}
