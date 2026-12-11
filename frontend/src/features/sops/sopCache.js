const PREFIX = "ojasyn_recent_sops_";
const MAX_CACHED = 50;

export function loadCachedSops(orgId) {
  if (!orgId) return [];
  try {
    const raw = window.localStorage.getItem(`${PREFIX}${orgId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function upsertCachedSop(orgId, sop) {
  if (!orgId || !sop?.id) return loadCachedSops(orgId);
  try {
    const existing = loadCachedSops(orgId).filter((item) => item?.id !== sop.id);
    const next = [sop, ...existing].slice(0, MAX_CACHED);
    window.localStorage.setItem(`${PREFIX}${orgId}`, JSON.stringify(next));
    return next;
  } catch {
    return [sop];
  }
}
