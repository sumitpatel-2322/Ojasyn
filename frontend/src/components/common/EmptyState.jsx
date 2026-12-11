import React from "react";

export default function EmptyState({
  icon = "▤",
  title = "No records found",
  description = "Nothing matches the current view.",
  action = null,
}) {
  return (
    <div
      style={{
        padding: "36px 20px",
        textAlign: "center",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 8,
      }}
    >
      <div style={{ fontSize: 26, color: "var(--c-a78bfa)" }} aria-hidden="true">
        {icon}
      </div>
      <strong style={{ fontSize: 14, color: "var(--c-f2f5fa)" }}>{title}</strong>
      {description && (
        <span className="qms-muted" style={{ maxWidth: 420 }}>
          {description}
        </span>
      )}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
}
