import React from "react";

export default function Spinner({ label = "Loading...", inline = false }) {
  if (inline) {
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <span className="qms-spinner" aria-hidden="true" />
        {label && <span className="qms-muted">{label}</span>}
      </span>
    );
  }
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        padding: "32px 16px",
      }}
    >
      <span className="qms-spinner" aria-hidden="true" />
      <span className="qms-muted">{label}</span>
    </div>
  );
}
