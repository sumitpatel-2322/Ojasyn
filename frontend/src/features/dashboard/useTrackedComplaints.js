import { useCallback, useEffect, useState } from "react";
import { apiClient, parseApiError } from "../../api/client";
import { getTrackedComplaints } from "../complaints/trackingStore";

const TERMINAL_STATUSES = new Set(["CLOSED", "REJECTED"]);

/**
 * Loads locally stored tracked complaints for `userEmail` (read-only) and
 * hydrates each record against `GET /complaints/{id}` using `X-Tracking-Token`.
 */
export function useTrackedComplaints(userEmail) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    const stored = getTrackedComplaints(userEmail || "guest");
    if (stored.length === 0) {
      setItems([]);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const results = await Promise.allSettled(
        stored.map((entry) =>
          apiClient.get(`/complaints/${entry.id}`, {
            headers: { "X-Tracking-Token": entry.tracking_token },
            skipOrgHeader: true,
          })
        )
      );

      let firstError = null;
      const hydrated = stored.map((entry, idx) => {
        const res = results[idx];
        if (res.status === "fulfilled" && res.value?.data) {
          const live = res.value.data;
          return {
            ...entry,
            complaint_number: live.complaint_number || entry.complaint_number,
            status: live.status || entry.status,
            source_channel: live.source_channel || null,
            reported_product_name:
              live.reported_product_name ?? entry.reported_product_name,
            reported_batch_number:
              live.reported_batch_number ?? entry.reported_batch_number,
            defect_category: live.defect_category || null,
            created_at: live.created_at || entry.created_at,
            acknowledged_at: live.acknowledged_at || null,
            due_at: live.due_at || null,
            closed_at: live.closed_at || null,
            eventsCount: Array.isArray(live.events) ? live.events.length : 0,
            communicationsCount: Array.isArray(live.communications)
              ? live.communications.length
              : 0,
            attachmentsCount: Array.isArray(live.attachments)
              ? live.attachments.length
              : 0,
            hydrated: true,
          };
        }

        if (!firstError && res.status === "rejected") {
          firstError = parseApiError(res.reason);
        }

        return {
          ...entry,
          eventsCount: 0,
          communicationsCount: 0,
          attachmentsCount: 0,
          hydrated: false,
        };
      });

      setItems(hydrated);
      if (firstError && hydrated.every((item) => !item.hydrated)) {
        setError(firstError);
      }
    } finally {
      setLoading(false);
    }
  }, [userEmail]);

  useEffect(() => {
    reload();
  }, [reload]);

  const totalCount = items.length;
  const closedCount = items.filter((c) =>
    TERMINAL_STATUSES.has(String(c.status || "").toUpperCase())
  ).length;
  const inProgressCount = totalCount - closedCount;
  const totalCommunications = items.reduce(
    (sum, c) => sum + (c.communicationsCount || 0),
    0
  );

  return {
    items,
    loading,
    error,
    setError,
    reload,
    stats: {
      total: totalCount,
      inProgress: inProgressCount,
      closed: closedCount,
      communications: totalCommunications,
    },
  };
}
