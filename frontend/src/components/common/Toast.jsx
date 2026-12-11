import React, { createContext, useCallback, useContext, useState } from "react";

const ToastContext = createContext({
  showToast: () => {},
  success: () => {},
  error: () => {},
  info: () => {},
});

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = "info", duration = 4500) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
    },
    [removeToast]
  );

  const value = {
    showToast,
    success: (msg) => showToast(msg, "success"),
    error: (msg) => showToast(msg, "error", 6500),
    info: (msg) => showToast(msg, "info"),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="qms-toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`qms-toast ${t.type}`}>
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() => removeToast(t.id)}
              style={{
                border: 0,
                background: "none",
                color: "var(--c-9eacc0)",
                cursor: "pointer",
                fontSize: 16,
                lineHeight: 1,
              }}
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

export function ErrorBanner({ error, onReload, onDismiss }) {
  if (!error) return null;
  const parsed = typeof error === "string" ? { friendlyMessage: error } : error;
  const isConflict =
    parsed.status === 409 ||
    parsed.error_code === "OPTIMISTIC_LOCK_CONFLICT" ||
    parsed.error_code === "INVALID_STATE_TRANSITION";
  const allowedTargets = parsed.details?.allowed_targets;

  return (
    <div className="qms-banner" role="alert">
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <strong>{parsed.friendlyMessage || parsed.message || "Request failed."}</strong>
        {parsed.message && parsed.friendlyMessage && parsed.message !== parsed.friendlyMessage && (
          <span className="qms-muted">{parsed.message}</span>
        )}
        {Array.isArray(allowedTargets) && allowedTargets.length > 0 && (
          <span className="qms-muted">
            Allowed transitions: {allowedTargets.join(", ")}
          </span>
        )}
        {(parsed.error_code || parsed.correlation_id) && (
          <span className="qms-muted" style={{ fontSize: 11 }}>
            {parsed.error_code ? `Code: ${parsed.error_code}` : ""}
            {parsed.correlation_id ? ` · Ref: ${parsed.correlation_id}` : ""}
          </span>
        )}
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        {isConflict && onReload && (
          <button type="button" className="qms-btn qms-btn-sm qms-btn-secondary" onClick={onReload}>
            Reload latest
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            className="qms-btn qms-btn-sm"
            onClick={onDismiss}
            aria-label="Dismiss error"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}
