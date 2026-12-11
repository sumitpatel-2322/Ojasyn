export const ORGANIZATION_STATUS = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "ACTIVE",
  "NEEDS_INFORMATION",
  "SUSPENDED",
  "REJECTED",
  "CLOSED",
];

export const ORGANIZATION_TYPE = [
  "MANUFACTURER",
  "API_MANUFACTURER",
  "FDF_MANUFACTURER",
  "CONTRACT_MANUFACTURER",
  "IMPORTER",
  "MARKETER",
];

export const SITE_TYPE = [
  "MANUFACTURING",
  "API",
  "FDF",
  "QC_LAB",
  "WAREHOUSE",
  "PACKAGING",
  "R_AND_D",
  "DISTRIBUTION",
  "COMBINED",
];

export const SITE_STATUS = [
  "DRAFT",
  "SUBMITTED",
  "PENDING_VERIFICATION",
  "ACTIVE",
  "NEEDS_INFORMATION",
  "INACTIVE",
  "SUSPENDED",
];

export const MEMBERSHIP_STATUS = [
  "INVITED",
  "PENDING_ACCEPTANCE",
  "PENDING_APPROVAL",
  "ACTIVE",
  "EXPIRED",
  "REJECTED",
  "SUSPENDED",
  "REVOKED",
];

export const COMPLAINT_STATUS = [
  "UNROUTED_TRIAGE",
  "RECEIVED",
  "TRIAGED",
  "WAITING_INFO",
  "INVESTIGATION_OPEN",
  "UNDER_QA_REVIEW",
  "ACTION_PENDING",
  "CLOSED",
  "REJECTED",
];

export const COMPLAINT_SOURCE = [
  "WEBSITE",
  "EMAIL",
  "STAFF",
  "CHEMIST",
  "PARTNER",
  "API",
  "PHONE_ENTRY",
];

export const SEVERITY = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
export const PRIORITY = ["LOW", "MEDIUM", "HIGH", "URGENT"];

export const BATCH_RESOLUTION_OUTCOME = [
  "MATCHED",
  "MULTIPLE_CANDIDATES",
  "MANUAL_LINKED",
  "NOT_FOUND",
  "INSUFFICIENT_INFO",
  "HUMAN_VERIFICATION_REQUIRED",
];

export const BATCH_MATCH_STATUS = ["PROPOSED", "VERIFIED", "REJECTED", "MANUAL_LINK"];

export const COMMUNICATION_CHANNEL = [
  "EMAIL",
  "PORTAL",
  "PHONE",
  "LETTER",
  "INTERNAL_NOTE",
];

export const COMMUNICATION_DIRECTION = ["INBOUND", "OUTBOUND", "INTERNAL"];

export const COMMUNICATION_TYPE = [
  "GENERAL",
  "ACKNOWLEDGEMENT",
  "INFO_REQUEST",
  "REPORTER_REPLY",
  "STATUS_UPDATE",
  "CLOSURE_NOTIFICATION",
  "INTERNAL_NOTE",
];

export const BATCH_STATUS = [
  "PLANNED",
  "IN_PROCESS",
  "QUARANTINED",
  "UNDER_QUALITY_REVIEW",
  "RELEASED",
  "REJECTED",
  "REWORKED",
  "RECALLED",
  "EXPIRED",
];

export const QUALITY_REVIEW_STATUS = ["PENDING", "IN_REVIEW", "APPROVED", "REJECTED", "HOLD"];

export const INVESTIGATION_STATUS = [
  "QUEUED",
  "PROCESSING",
  "WAITING_FOR_INFORMATION",
  "FAILED",
  "COMPLETED",
  "UNDER_QA_REVIEW",
  "APPROVED",
  "CLOSED",
];

export const DEVIATION_STATUS = [
  "OPEN",
  "UNDER_INVESTIGATION",
  "CAPA_PENDING",
  "QA_REVIEW",
  "CLOSED",
];

export const CAPA_STATUS = [
  "DRAFT",
  "OPEN",
  "ACTIONS_IN_PROGRESS",
  "EFFECTIVENESS_REVIEW",
  "CLOSED",
];

export const INVESTIGATION_TRIGGER_TYPE = ["COMPLAINT", "DEVIATION", "MANUAL", "OOS"];

export const HYPOTHESIS_STATUS = [
  "PROPOSED",
  "UNDER_REVIEW",
  "NEEDS_MORE_EVIDENCE",
  "ACCEPTED",
  "REJECTED",
  "INCONCLUSIVE",
];

export const HYPOTHESIS_DECISIONS = [
  "UNDER_REVIEW",
  "NEEDS_MORE_EVIDENCE",
  "ACCEPTED",
  "REJECTED",
  "INCONCLUSIVE",
];

export const REPORT_STATUS = [
  "DRAFT",
  "GENERATED",
  "UNDER_REVIEW",
  "APPROVED",
  "SUPERSEDED",
];

export const DEVIATION_CLASSIFICATION = ["MINOR", "MAJOR", "CRITICAL"];

export const DEVIATION_SOURCE_TYPE = [
  "COMPLAINT",
  "INVESTIGATION",
  "SOP_COMPLIANCE_RESULT",
  "BATCH_EXECUTION",
  "QC_RESULT",
  "EQUIPMENT_CALIBRATION",
  "MANUAL",
  "OTHER",
];

export const CAPA_TYPE = ["CORRECTIVE", "PREVENTIVE", "BOTH"];

export const CAPA_SOURCE_TYPE = ["COMPLAINT", "INVESTIGATION", "DEVIATION", "MANUAL"];

export const CAPA_ACTION_TYPE = ["CORRECTIVE", "PREVENTIVE", "CONTAINMENT"];

export const CAPA_ACTION_STATUS = [
  "PENDING",
  "IN_PROGRESS",
  "COMPLETED",
  "VERIFIED",
  "CANCELLED",
];

export const EFFECTIVENESS_CHECK_STATUS = [
  "PENDING",
  "EFFECTIVE",
  "INEFFECTIVE",
  "INCONCLUSIVE",
];

export const PRODUCT_STATUS = ["DRAFT", "ACTIVE", "DISCONTINUED", "BLOCKED"];
export const REGULATORY_AUTH_STATUS = ["PENDING", "ACTIVE", "SUSPENDED", "WITHDRAWN"];
export const MATERIAL_TYPE = [
  "API",
  "EXCIPIENT",
  "PACKAGING_PRIMARY",
  "PACKAGING_SECONDARY",
  "SOLVENT",
  "REAGENT",
  "OTHER",
];
export const MATERIAL_STATUS = ["DRAFT", "ACTIVE", "BLOCKED", "DISCONTINUED"];
export const MATERIAL_QUALIFICATION_STATUS = [
  "DRAFT",
  "UNDER_QUALIFICATION",
  "APPROVED",
  "DISQUALIFIED",
  "OBSOLETE",
];
export const SUPPLIER_LOT_STATUS = [
  "QUARANTINED",
  "RELEASED",
  "REJECTED",
  "EXHAUSTED",
  "BLOCKED",
];
export const BATCH_DISPOSITION_DECISION = [
  "RELEASED",
  "QUARANTINED",
  "REJECTED",
  "REWORKED",
];
export const BATCH_RELATION_TYPE = ["SPLIT", "MERGE", "REWORK", "REPACK", "CONVERSION"];
export const BATCH_DOCUMENT_ROLE = [
  "BMR",
  "BPR",
  "COA",
  "QC_RAW_DATA",
  "PACKAGING_RECORD",
  "DISPOSITION_CERT",
  "OTHER",
];
export const BATCH_MOVEMENT_EVENT_TYPE = [
  "PRODUCED",
  "QUARANTINE_HOLD",
  "RELEASED",
  "DISPATCH",
  "RECEIPT",
  "RETURN",
  "RECALL",
  "DISPOSAL",
  "REWORK",
];
export const DOCUMENT_TYPE = [
  "SOP",
  "BMR",
  "BPR",
  "QC_RAW_DATA",
  "COA",
  "LICENCE",
  "COMPLAINT_ATTACHMENT",
  "COMPLAINT_EVIDENCE",
  "INVESTIGATION_REPORT",
  "SHIPMENT_DOC",
  "OTHER",
];
export const CONFIDENTIALITY_LEVEL = [
  "INTERNAL",
  "CONFIDENTIAL",
  "RESTRICTED",
  "PUBLIC_INTAKE",
];
export const DOCUMENT_STATUS = ["DRAFT", "ACTIVE", "SUPERSEDED", "ARCHIVED"];
export const SCAN_STATUS = ["PENDING_SCAN", "CLEAN", "QUARANTINED"];
export const EXTRACTION_JOB_STATUS = ["QUEUED", "RUNNING", "COMPLETED", "FAILED"];
export const SOP_STATUS = ["DRAFT", "ACTIVE", "SUPERSEDED", "OBSOLETE", "ARCHIVED"];
export const SOP_REVISION_STATUS = [
  "DRAFT",
  "REVIEW",
  "APPROVED",
  "EFFECTIVE",
  "SUPERSEDED",
  "OBSOLETE",
  "REJECTED",
];
export const SOP_PARAMETER_DATA_TYPE = [
  "NUMERIC",
  "TEXT",
  "BOOLEAN",
  "ENUM",
  "PASS_FAIL",
  "NONE",
];
export const SOP_RESOLUTION_OUTCOME = [
  "RESOLVED",
  "NO_APPLICABLE_REVISION",
  "AMBIGUOUS_MULTIPLE_REVISIONS",
  "EXPIRED_ONLY",
  "PENDING_APPROVAL_ONLY",
  "SOP_NOT_FOUND",
];

export const EMAIL_PROVIDER_TYPE = ["MOCK", "IMAP", "SMTP", "WEBHOOK"];

export const INBOUND_EMAIL_TRIAGE_STATUS = [
  "RECEIVED",
  "CLASSIFIED",
  "COMPLAINT_CREATED",
  "MANUAL_TRIAGE_PENDING",
  "TRIAGED_COMPLAINT",
  "TRIAGED_NON_COMPLAINT",
  "DUPLICATE",
  "FAILED",
];

export const APPROVAL_DECISION = ["APPROVED", "REJECTED", "REQUEST_MORE_WORK"];

export const REVIEW_DECISION = [
  "UNDER_REVIEW",
  "ACTIVE",
  "NEEDS_INFORMATION",
  "REJECTED",
  "SUSPENDED",
  "INACTIVE",
];

export const LICENSE_TYPES = [
  "WHO_GMP",
  "US_FDA",
  "EU_GMP",
  "CDSCO_MFG",
  "STATE_FDA",
];

export const DEFECT_CATEGORIES = [
  "QUALITY_DEFECT",
  "PACKAGING_DEFECT",
  "CONTAMINATION",
  "LABELING_ERROR",
  "ADVERSE_EVENT",
];

export const STATUS_TONE_MAP = {
  ACTIVE: "success",
  APPROVED: "success",
  RELEASED: "success",
  CLEAN: "success",
  COMPLETED: "success",
  VERIFIED: "success",
  PASS: "success",
  VALID: "success",
  CLOSED: "success",
  MET: "success",
  MATCHED: "success",
  MANUAL_LINKED: "success",
  MANUAL_LINK: "success",
  DELIVERED: "success",
  SENT: "success",
  TRIAGED_COMPLAINT: "success",
  COMPLAINT_CREATED: "success",
  EFFECTIVE: "success",
  ACCEPTED: "success",
  GENERATED: "info",
  STARTED: "info",
  QA_REVIEW: "purple",
  CORRECTIVE: "info",
  PREVENTIVE: "purple",
  BOTH: "purple",
  CONTAINMENT: "warning",
  MINOR: "info",
  MAJOR: "warning",
  NEEDS_MORE_EVIDENCE: "warning",
  INCONCLUSIVE: "warning",
  RETRYABLE: "warning",
  WAITING: "warning",
  SKIPPED: "neutral",
  CANCELLED: "neutral",
  SUPERSEDED: "neutral",
  DEAD_LETTER: "danger",
  ON_TRACK: "success",
  LOW: "info",

  RECEIVED: "info",
  SUBMITTED: "info",
  UNDER_REVIEW: "info",
  IN_PROCESS: "info",
  PROCESSING: "info",
  RUNNING: "info",
  IN_TESTING: "info",
  TRIAGED: "purple",
  INVESTIGATION_OPEN: "purple",
  UNDER_QA_REVIEW: "purple",
  UNDER_QUALITY_REVIEW: "purple",
  UNDER_INVESTIGATION: "purple",
  ACTIONS_IN_PROGRESS: "purple",
  EFFECTIVENESS_REVIEW: "purple",
  PROPOSED: "purple",
  CLASSIFIED: "info",
  PLANNED: "neutral",
  DRAFT: "neutral",
  REGISTERED: "neutral",
  PENDING: "neutral",
  QUEUED: "neutral",
  NOT_APPLICABLE: "neutral",
  TRIAGED_NON_COMPLAINT: "neutral",

  WAITING_INFO: "warning",
  WAITING_FOR_INFORMATION: "warning",
  WAITING_FOR_HUMAN: "warning",
  NEEDS_INFORMATION: "warning",
  PENDING_APPROVAL: "warning",
  PENDING_ACCEPTANCE: "warning",
  PENDING_VERIFICATION: "warning",
  PENDING_REVIEW: "warning",
  PENDING_SCAN: "warning",
  ACTION_PENDING: "warning",
  CAPA_PENDING: "warning",
  INVITED: "warning",
  AT_RISK: "warning",
  MEDIUM: "warning",
  HIGH: "warning",
  URGENT: "danger",
  UNROUTED_TRIAGE: "warning",
  MANUAL_TRIAGE_PENDING: "warning",
  HUMAN_VERIFICATION_REQUIRED: "warning",
  MULTIPLE_CANDIDATES: "warning",
  QUARANTINED: "warning",
  HOLD: "warning",
  OPEN: "warning",
  CALIBRATION_DUE: "warning",

  CRITICAL: "danger",
  REJECTED: "danger",
  REVOKED: "danger",
  SUSPENDED: "danger",
  FAILED: "danger",
  BREACHED: "danger",
  FAIL: "danger",
  RECALLED: "danger",
  BLOCKED: "danger",
  EXPIRED: "danger",
  INEFFECTIVE: "danger",
  NOT_FOUND: "danger",
  OUT_OF_SERVICE: "danger",
  DECOMMISSIONED: "danger",
  RESOLVED: "success",
  REVIEW: "purple",
  UNDER_QUALIFICATION: "info",
  DISCONTINUED: "neutral",
  OBSOLETE: "neutral",
  ARCHIVED: "neutral",
  WITHDRAWN: "danger",
  DISQUALIFIED: "danger",
  EXHAUSTED: "warning",
  REWORKED: "warning",
  NO_APPLICABLE_REVISION: "warning",
  AMBIGUOUS_MULTIPLE_REVISIONS: "danger",
  EXPIRED_ONLY: "warning",
  PENDING_APPROVAL_ONLY: "warning",
  SOP_NOT_FOUND: "danger",
  PRODUCED: "info",
  QUARANTINE_HOLD: "warning",
  DISPATCH: "info",
  RECEIPT: "success",
  RETURN: "warning",
  RECALL: "danger",
  DISPOSAL: "neutral",
  REWORK: "warning",
};

export function formatEnumLabel(value) {
  if (!value) return "—";
  return String(value)
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}
