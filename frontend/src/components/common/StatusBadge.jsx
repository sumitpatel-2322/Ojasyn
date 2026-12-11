import React from "react";
import { STATUS_TONE_MAP, formatEnumLabel } from "../../constants/enums";

export default function StatusBadge({ status, label, className = "" }) {
  const tone = STATUS_TONE_MAP[String(status || "").toUpperCase()] || "neutral";
  return (
    <span className={`qms-badge qms-badge-${tone} ${className}`.trim()}>
      {label || formatEnumLabel(status)}
    </span>
  );
}
