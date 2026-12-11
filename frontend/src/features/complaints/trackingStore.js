const STORAGE_KEY = "ojasyn_tracked_complaints_v1";

function readAll() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeAll(map) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function normalizeScope(scopeKey) {
  return String(scopeKey || "guest").trim().toLowerCase() || "guest";
}

export function getTrackedComplaints(scopeKey = "guest") {
  const map = readAll();
  const key = normalizeScope(scopeKey);
  const list = map[key];
  return Array.isArray(list) ? list : [];
}

export function saveTrackedComplaint(entry, scopeKey = "guest") {
  if (!entry?.id || !entry?.tracking_token) return getTrackedComplaints(scopeKey);
  const map = readAll();
  const key = normalizeScope(scopeKey);
  const current = Array.isArray(map[key]) ? map[key] : [];
  const filtered = current.filter((item) => item.id !== entry.id);
  const next = [
    {
      id: entry.id,
      complaint_number: entry.complaint_number || "",
      tracking_token: entry.tracking_token,
      reported_product_name: entry.reported_product_name || "",
      reported_batch_number: entry.reported_batch_number || "",
      status: entry.status || "RECEIVED",
      created_at: entry.created_at || new Date().toISOString(),
    },
    ...filtered,
  ];
  map[key] = next;
  writeAll(map);
  return next;
}

export function removeTrackedComplaint(id, scopeKey = "guest") {
  const map = readAll();
  const key = normalizeScope(scopeKey);
  const current = Array.isArray(map[key]) ? map[key] : [];
  map[key] = current.filter((item) => item.id !== id);
  writeAll(map);
  return map[key];
}
