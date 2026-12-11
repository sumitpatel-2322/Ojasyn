import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import {
  getUnreadNotificationCount,
  listNotifications,
  markNotificationRead,
  openNotificationStream,
} from "../../api/governance";
import DataTable from "../../components/common/DataTable";
import StatusBadge from "../../components/common/StatusBadge";
import { usePermission } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";
import { formatEnumLabel } from "../../constants/enums";

const AGGREGATE_ROUTE_PREFIX = {
  COMPLAINT: "/complaints",
  COMPLAINTS: "/complaints",
  INVESTIGATION: "/investigations",
  INVESTIGATIONS: "/investigations",
  DEVIATION: "/deviations",
  DEVIATIONS: "/deviations",
  CAPA: "/capas",
  CAPAS: "/capas",
  BATCH: "/batches",
  BATCHES: "/batches",
  DOCUMENT: "/documents",
  DOCUMENTS: "/documents",
  SOP: "/sops",
  SOPS: "/sops",
  PRODUCT: "/products",
  PRODUCTS: "/products",
};

function getAggregateRoute(aggregateType, aggregateId) {
  if (!aggregateType || !aggregateId) return null;
  const prefix = AGGREGATE_ROUTE_PREFIX[String(aggregateType).trim().toUpperCase()];
  return prefix ? `${prefix}/${aggregateId}` : null;
}

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return String(iso);
  }
}

function normalizeStreamNotification(payload, frameId) {
  if (!payload || typeof payload !== "object") return null;
  const id = payload.notification_id || payload.id;
  if (!id) return null;
  const seqNum = Number(payload.delivery_seq ?? frameId ?? 0);
  return {
    id: String(id),
    delivery_seq: Number.isFinite(seqNum) ? seqNum : 0,
    organization_id: payload.organization_id || null,
    recipient_membership_id: payload.recipient_membership_id || null,
    event_type: payload.event_type || "NOTIFICATION",
    aggregate_type: payload.aggregate_type || "",
    aggregate_id: payload.aggregate_id || null,
    title: payload.title || formatEnumLabel(payload.event_type || "Notification"),
    body: payload.body || "",
    created_at: payload.created_at || new Date().toISOString(),
    read_at: payload.read_at || null,
    delivery_status: payload.delivery_status || (payload.read_at ? "DELIVERED" : "PENDING"),
  };
}

const STREAM_STATUS_META = {
  disconnected: { tone: "neutral", label: "Stream Disconnected" },
  connecting: { tone: "info", label: "Stream Connecting..." },
  connected: { tone: "success", label: "Live Stream Connected" },
  error: { tone: "danger", label: "Stream Error" },
};

export default function NotificationsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const auth = useSelector((state) => state.auth);
  const canRead = usePermission("notification.read");

  const accessToken = auth.accessToken;
  const activeOrgId = auth.activeOrgId;

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [markingId, setMarkingId] = useState(null);
  const [markingPage, setMarkingPage] = useState(false);

  // SSE stream starts disconnected by default
  const [streamStatus, setStreamStatus] = useState("disconnected");
  const [streamError, setStreamError] = useState(null);
  const [streamCount, setStreamCount] = useState(0);

  const abortControllerRef = useRef(null);
  const afterSeqRef = useRef(0);
  const seenIdsRef = useRef(new Set());
  const pageRef = useRef(page);
  const unreadOnlyRef = useRef(unreadOnly);

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    unreadOnlyRef.current = unreadOnly;
  }, [unreadOnly]);

  const disconnectStream = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setStreamStatus("disconnected");
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!canRead || !activeOrgId) {
      setItems([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [listRes, countRes] = await Promise.all([
        listNotifications({
          unread_only: unreadOnly,
          page,
          page_size: pageSize,
        }),
        getUnreadNotificationCount(),
      ]);
      const loaded = listRes?.items || [];
      setItems(loaded);
      setTotal(listRes?.total || 0);
      setUnreadCount(countRes?.unread_count ?? 0);

      for (const n of loaded) {
        if (n.id) seenIdsRef.current.add(String(n.id));
        const seq = Number(n.delivery_seq || 0);
        if (seq > afterSeqRef.current) {
          afterSeqRef.current = seq;
        }
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [canRead, activeOrgId, unreadOnly, page]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  // Reset cursor and disconnect stream when switching organizations or unmounting
  useEffect(() => {
    afterSeqRef.current = 0;
    seenIdsRef.current = new Set();
    setStreamError(null);
    setStreamCount(0);
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, [activeOrgId]);

  const connectStream = useCallback(() => {
    if (!accessToken || !activeOrgId || !canRead) return;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setStreamError(null);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    openNotificationStream({
      accessToken,
      orgId: activeOrgId,
      afterSeq: afterSeqRef.current,
      signal: controller.signal,
      onStatus: (nextStatus) => {
        if (abortControllerRef.current === controller || nextStatus === "disconnected") {
          setStreamStatus(nextStatus);
        }
      },
      onError: (err) => {
        if (controller.signal.aborted) return;
        const msg = err?.message || "Notification stream error.";
        setStreamError(msg);
        toast.error(msg);
      },
      onEvent: (frame) => {
        const incoming = normalizeStreamNotification(frame?.data, frame?.id);
        if (!incoming) return;

        if (incoming.delivery_seq > afterSeqRef.current) {
          afterSeqRef.current = incoming.delivery_seq;
        }

        const alreadySeen = seenIdsRef.current.has(incoming.id);
        seenIdsRef.current.add(incoming.id);
        setStreamCount((c) => c + 1);

        if (!alreadySeen && !incoming.read_at) {
          setUnreadCount((c) => c + 1);
          toast.info(`New notification: ${incoming.title}`);
        }

        setItems((prev) => {
          const exists = prev.some((row) => row.id === incoming.id);
          if (exists) {
            return prev.map((row) => (row.id === incoming.id ? { ...row, ...incoming } : row));
          }
          if (pageRef.current !== 1) return prev;
          if (unreadOnlyRef.current && incoming.read_at) return prev;
          return [incoming, ...prev].slice(0, pageSize);
        });

        if (!alreadySeen && (!unreadOnlyRef.current || !incoming.read_at)) {
          setTotal((t) => t + 1);
        }
      },
    });
  }, [accessToken, activeOrgId, canRead, toast]);

  const handleToggleStream = () => {
    if (streamStatus === "connected" || streamStatus === "connecting") {
      disconnectStream();
    } else {
      connectStream();
    }
  };

  const handleMarkRead = async (row) => {
    if (!row || row.read_at) return;
    setMarkingId(row.id);
    setError(null);
    try {
      const updated = await markNotificationRead(row.id);
      setItems((prev) => {
        if (unreadOnly) {
          return prev.filter((item) => item.id !== row.id);
        }
        return prev.map((item) => (item.id === row.id ? updated : item));
      });
      if (unreadOnly) {
        setTotal((t) => Math.max(0, t - 1));
      }
      setUnreadCount((c) => Math.max(0, c - 1));
      toast.success("Notification marked as read.");
    } catch (err) {
      setError(err);
      toast.error(err?.friendlyMessage || "Failed to mark notification as read.");
    } finally {
      setMarkingId(null);
    }
  };

  const unreadOnPage = useMemo(() => items.filter((n) => !n.read_at), [items]);

  const handleMarkPageRead = async () => {
    if (unreadOnPage.length === 0) return;
    setMarkingPage(true);
    setError(null);
    try {
      const results = await Promise.allSettled(
        unreadOnPage.map((n) => markNotificationRead(n.id))
      );
      const succeeded = new Map();
      let failedCount = 0;
      results.forEach((res, idx) => {
        if (res.status === "fulfilled") {
          succeeded.set(unreadOnPage[idx].id, res.value);
        } else {
          failedCount += 1;
        }
      });

      const markedCount = succeeded.size;
      if (markedCount > 0) {
        setUnreadCount((c) => Math.max(0, c - markedCount));
        if (unreadOnly) {
          await loadNotifications();
        } else {
          setItems((prev) =>
            prev.map((item) => (succeeded.has(item.id) ? succeeded.get(item.id) : item))
          );
        }
        toast.success(`Marked ${markedCount} notification${markedCount === 1 ? "" : "s"} as read.`);
      }
      if (failedCount > 0) {
        toast.error(`${failedCount} notification(s) could not be marked as read.`);
      }
    } catch (err) {
      setError(err);
    } finally {
      setMarkingPage(false);
    }
  };

  const handleToggleUnreadOnly = () => {
    setPage(1);
    setUnreadOnly((prev) => !prev);
  };

  const columns = useMemo(
    () => [
      {
        key: "delivery_seq",
        label: "Delivery Seq",
        render: (row) => (
          <span style={{ fontFamily: "monospace", fontWeight: 700, color: "var(--c-d0bdff)" }}>
            #{row.delivery_seq ?? "—"}
          </span>
        ),
      },
      {
        key: "title",
        label: "Notification",
        render: (row) => (
          <div style={{ display: "flex", flexDirection: "column", gap: 3, maxWidth: 420 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              {!row.read_at && (
                <span
                  aria-label="Unread"
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: "var(--c-8965ff)",
                    flexShrink: 0,
                  }}
                />
              )}
              <strong style={{ color: "var(--c-f2f5fa)", fontSize: 13 }}>{row.title || "—"}</strong>
            </div>
            {row.body && (
              <span className="qms-muted" style={{ fontSize: 12, lineHeight: 1.4 }}>
                {row.body}
              </span>
            )}
          </div>
        ),
      },
      {
        key: "event_type",
        label: "Event Type",
        render: (row) => (
          <span className="qms-badge qms-badge-info">{formatEnumLabel(row.event_type)}</span>
        ),
      },
      {
        key: "aggregate_type",
        label: "Aggregate Type",
        render: (row) => (
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontWeight: 600 }}>{formatEnumLabel(row.aggregate_type)}</span>
            {row.aggregate_id && (
              <span className="qms-muted" style={{ fontSize: 11, fontFamily: "monospace" }}>
                {String(row.aggregate_id).slice(0, 8)}
              </span>
            )}
          </div>
        ),
      },
      {
        key: "created_at",
        label: "Created At",
        render: (row) => <span style={{ whiteSpace: "nowrap" }}>{formatDate(row.created_at)}</span>,
      },
      {
        key: "read_at",
        label: "Read Status",
        render: (row) => (
          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
            <StatusBadge
              status={row.read_at ? "DELIVERED" : "OPEN"}
              label={row.read_at ? "Read" : "Unread"}
            />
            {row.read_at && (
              <span className="qms-muted" style={{ fontSize: 10.5, whiteSpace: "nowrap" }}>
                {formatDate(row.read_at)}
              </span>
            )}
          </div>
        ),
      },
      {
        key: "actions",
        label: "Actions",
        render: (row) => {
          const targetRoute = getAggregateRoute(row.aggregate_type, row.aggregate_id);
          return (
            <div style={{ display: "flex", gap: 6, flexWrap: "nowrap" }}>
              {!row.read_at && (
                <button
                  type="button"
                  className="qms-btn qms-btn-sm qms-btn-secondary"
                  disabled={markingId === row.id || markingPage}
                  onClick={() => handleMarkRead(row)}
                >
                  {markingId === row.id ? "Marking..." : "Mark read"}
                </button>
              )}
              {targetRoute && (
                <button
                  type="button"
                  className="qms-btn qms-btn-sm qms-btn-primary"
                  onClick={() => navigate(targetRoute)}
                >
                  Open
                </button>
              )}
            </div>
          );
        },
      },
    ],
    [markingId, markingPage, navigate]
  );

  const streamMeta = STREAM_STATUS_META[streamStatus] || STREAM_STATUS_META.disconnected;
  const isStreamActive = streamStatus === "connected" || streamStatus === "connecting";

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">Governance & Alerts</div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <h1>Notification Center</h1>
            <span
              className={`qms-badge ${unreadCount > 0 ? "qms-badge-purple" : "qms-badge-neutral"}`}
              aria-label={`Unread notifications: ${unreadCount}`}
            >
              {unreadCount} Unread
            </span>
          </div>
          <p>
            Durable organization inbox with keyset-ordered delivery sequences and optional live SSE updates.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            className={`qms-btn ${isStreamActive ? "qms-btn-danger" : "qms-btn-secondary"}`}
            onClick={handleToggleStream}
            disabled={!canRead || !activeOrgId}
          >
            {isStreamActive ? "Disconnect Stream" : "Connect Live Stream"}
          </button>
          <button
            type="button"
            className="qms-btn qms-btn-secondary"
            onClick={handleMarkPageRead}
            disabled={loading || markingPage || unreadOnPage.length === 0}
          >
            {markingPage ? "Marking page..." : `Mark page read (${unreadOnPage.length})`}
          </button>
          <button
            type="button"
            className="qms-btn qms-btn-primary"
            onClick={loadNotifications}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      <ErrorBanner error={error} onReload={loadNotifications} onDismiss={() => setError(null)} />
      {streamError && (
        <ErrorBanner error={streamError} onDismiss={() => setStreamError(null)} />
      )}

      <div
        className="qms-card"
        style={{
          padding: "14px 18px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              cursor: "pointer",
              fontSize: 13,
              fontWeight: 600,
              color: "var(--c-f2f5fa)",
            }}
          >
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={handleToggleUnreadOnly}
              style={{ accentColor: "var(--c-8965ff)", width: 15, height: 15 }}
            />
            <span>Unread only</span>
          </label>
          <span className="qms-muted">
            Total matching: <strong>{total}</strong>
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span className={`qms-badge qms-badge-${streamMeta.tone}`}>{streamMeta.label}</span>
          {streamCount > 0 && (
            <span className="qms-muted" style={{ fontSize: 12 }}>
              Stream events received: <strong>{streamCount}</strong>
            </span>
          )}
        </div>
      </div>

      <div className="qms-card">
        <DataTable
          columns={columns}
          data={items}
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          loading={loading}
          emptyTitle={unreadOnly ? "No unread notifications" : "No notifications yet"}
          emptyDescription={
            unreadOnly
              ? "You are all caught up. Disable 'Unread only' to inspect previously read alerts."
              : "QMS workflow alerts for complaints, investigations, deviations, CAPAs, and documents will appear here."
          }
        />
      </div>
    </div>
  );
}
