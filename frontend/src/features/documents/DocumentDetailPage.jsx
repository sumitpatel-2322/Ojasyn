import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import {
  addDocumentVersion,
  downloadDocumentVersion,
  getDocument,
  getExtractionJob,
  listOrgSites,
  triggerDocumentExtraction,
} from "../../api/docsSops";
import { formatEnumLabel } from "../../constants/enums";
import StatusBadge from "../../components/common/StatusBadge";
import Spinner from "../../components/common/Spinner";
import EmptyState from "../../components/common/EmptyState";
import { PermissionGate, usePermission } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";

const ALLOWED_UPLOAD_MIMES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/tiff",
];
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function formatBytes(bytes) {
  if (bytes == null) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function DocumentDetailPage() {
  const { documentId } = useParams();
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const canUpload = usePermission("document.upload");
  const canDownload = usePermission("document.download");
  const canReadSites = usePermission("site.read");
  const orgId = auth.activeOrgId;

  const [doc, setDoc] = useState(null);
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Version upload modal
  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [versionFile, setVersionFile] = useState(null);
  const [versionLabel, setVersionLabel] = useState("");
  const [uploadingVersion, setUploadingVersion] = useState(false);
  const [versionError, setVersionError] = useState(null);

  // Download tracking
  const [downloadingId, setDownloadingId] = useState(null);

  // OCR Extraction state: track job(s) per version
  // { [versionId]: { job: ExtractionJobResponse, triggering: boolean, refreshing: boolean, error: any } }
  const [ocrByVersion, setOcrByVersion] = useState({});
  const [activeOcrVersionId, setActiveOcrVersionId] = useState(null);

  const loadDocument = useCallback(async () => {
    if (!documentId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getDocument(documentId);
      setDoc(data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    loadDocument();
  }, [loadDocument]);

  useEffect(() => {
    if (!canReadSites || !orgId) {
      setSites([]);
      return;
    }
    let cancelled = false;
    listOrgSites(orgId, { page: 1, page_size: 50 })
      .then((res) => {
        if (!cancelled) setSites(res.items || []);
      })
      .catch(() => {
        if (!cancelled) setSites([]);
      });
    return () => {
      cancelled = true;
    };
  }, [canReadSites, orgId]);

  const siteLabel = useMemo(() => {
    if (!doc?.site_id) return "Organization-wide";
    const found = sites.find((s) => s.id === doc.site_id);
    return found ? `${found.site_name} (${found.site_code})` : doc.site_id;
  }, [doc, sites]);

  const sortedVersions = useMemo(() => {
    const list = [...(doc?.versions || [])];
    list.sort((a, b) => (b.version_number || 0) - (a.version_number || 0));
    return list;
  }, [doc]);

  // Poll QUEUED / RUNNING extraction jobs every 2.5s with cleanup on unmount
  const pendingJobEntries = useMemo(() => {
    return Object.entries(ocrByVersion)
      .filter(([, entry]) => {
        const st = entry?.job?.status;
        return st === "QUEUED" || st === "RUNNING";
      })
      .map(([versionId, entry]) => ({ versionId, jobId: entry.job.id }));
  }, [ocrByVersion]);

  useEffect(() => {
    if (pendingJobEntries.length === 0) return undefined;

    let cancelled = false;
    const poll = async () => {
      await Promise.all(
        pendingJobEntries.map(async ({ versionId, jobId }) => {
          try {
            const jobData = await getExtractionJob(jobId);
            if (!cancelled) {
              setOcrByVersion((prev) => ({
                ...prev,
                [versionId]: {
                  ...(prev[versionId] || {}),
                  job: jobData,
                  error: null,
                },
              }));
            }
          } catch (err) {
            if (!cancelled) {
              setOcrByVersion((prev) => ({
                ...prev,
                [versionId]: {
                  ...(prev[versionId] || {}),
                  error: err,
                },
              }));
            }
          }
        })
      );
    };

    const timer = setInterval(poll, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [pendingJobEntries]);

  const handleDownload = async (version) => {
    setDownloadingId(version.id);
    setError(null);
    try {
      await downloadDocumentVersion(version.id, version.original_filename || "download");
      toast.success(`Downloaded ${version.original_filename}`);
    } catch (err) {
      setError(err);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleTriggerOcr = async (version) => {
    setActiveOcrVersionId(version.id);
    setOcrByVersion((prev) => ({
      ...prev,
      [version.id]: {
        ...(prev[version.id] || {}),
        triggering: true,
        error: null,
      },
    }));

    try {
      const job = await triggerDocumentExtraction(version.id);
      toast.info(`OCR extraction queued (Job ${job.id.slice(0, 8)}).`);
      let enrichedJob = job;
      try {
        enrichedJob = await getExtractionJob(job.id);
      } catch {
        // Keep initial 202 payload; polling will refresh it
      }
      setOcrByVersion((prev) => ({
        ...prev,
        [version.id]: {
          job: enrichedJob,
          triggering: false,
          refreshing: false,
          error: null,
        },
      }));
    } catch (err) {
      setOcrByVersion((prev) => ({
        ...prev,
        [version.id]: {
          ...(prev[version.id] || {}),
          triggering: false,
          error: err,
        },
      }));
    }
  };

  const handleRefreshJob = async (versionId, jobId) => {
    setOcrByVersion((prev) => ({
      ...prev,
      [versionId]: {
        ...(prev[versionId] || {}),
        refreshing: true,
        error: null,
      },
    }));
    try {
      const jobData = await getExtractionJob(jobId);
      setOcrByVersion((prev) => ({
        ...prev,
        [versionId]: {
          ...(prev[versionId] || {}),
          job: jobData,
          refreshing: false,
          error: null,
        },
      }));
    } catch (err) {
      setOcrByVersion((prev) => ({
        ...prev,
        [versionId]: {
          ...(prev[versionId] || {}),
          refreshing: false,
          error: err,
        },
      }));
    }
  };

  const handleVersionFileChange = (e) => {
    setVersionError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setVersionFile(null);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setVersionError("File exceeds 10 MB maximum upload size.");
      setVersionFile(null);
      return;
    }
    if (file.type && !ALLOWED_UPLOAD_MIMES.includes(file.type)) {
      setVersionError("Unsupported file type. Allowed: PDF, JPEG, PNG, TIFF.");
      setVersionFile(null);
      return;
    }
    setVersionFile(file);
  };

  const handleUploadVersionSubmit = async (e) => {
    e.preventDefault();
    setVersionError(null);
    if (!versionFile) {
      setVersionError("Please select a file.");
      return;
    }
    const fd = new FormData();
    fd.append("file", versionFile);
    if (versionLabel.trim()) {
      fd.append("version_label", versionLabel.trim());
    }
    setUploadingVersion(true);
    try {
      const createdVer = await addDocumentVersion(documentId, fd);
      toast.success(`Version v${createdVer.version_number} (${createdVer.version_label}) uploaded.`);
      setVersionModalOpen(false);
      setVersionFile(null);
      setVersionLabel("");
      await loadDocument();
    } catch (err) {
      setVersionError(err);
    } finally {
      setUploadingVersion(false);
    }
  };

  if (loading && !doc) {
    return (
      <div className="qms-page-wrap">
        <Spinner label="Loading document details..." />
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="qms-page-wrap">
        <ErrorBanner error={error || "Document not found."} onReload={loadDocument} />
        <div>
          <Link to="/documents" className="qms-btn">
            ← Back to Document Vault
          </Link>
        </div>
      </div>
    );
  }

  const activeOcrVersion = sortedVersions.find((v) => v.id === activeOcrVersionId) || null;
  const activeOcrState = activeOcrVersionId ? ocrByVersion[activeOcrVersionId] : null;
  const activeJob = activeOcrState?.job || null;
  const versionsWithOcr = sortedVersions.filter((v) => ocrByVersion[v.id]?.job || ocrByVersion[v.id]?.error);

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
            <Link to="/documents" className="qms-btn qms-btn-sm">
              ← Document Vault
            </Link>
            <span className="qms-eyebrow" style={{ marginBottom: 0 }}>
              {doc.document_code || doc.id.slice(0, 8)}
            </span>
            <StatusBadge status={doc.status} />
            <StatusBadge status={doc.confidentiality} />
            <span className="qms-badge qms-badge-info">
              {formatEnumLabel(doc.document_type)}
            </span>
            <span className="qms-muted" style={{ fontSize: 11.5 }}>
              v{doc.row_version}
            </span>
          </div>
          <h1>{doc.title}</h1>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="qms-btn qms-btn-secondary" onClick={loadDocument}>
            ↻ Refresh
          </button>
          <PermissionGate permission="document.upload">
            <button
              type="button"
              className="qms-btn qms-btn-primary"
              onClick={() => {
                setVersionFile(null);
                setVersionLabel("");
                setVersionError(null);
                setVersionModalOpen(true);
              }}
            >
              + Add New Version
            </button>
          </PermissionGate>
        </div>
      </div>

      <ErrorBanner error={error} onReload={loadDocument} onDismiss={() => setError(null)} />

      {/* Document Metadata */}
      <div className="qms-card">
        <h3 style={{ marginTop: 0 }}>Document Metadata</h3>
        <div className="qms-grid-4" style={{ gap: 14 }}>
          <div>
            <div className="qms-muted" style={{ fontSize: 11.5 }}>Document Code</div>
            <div style={{ fontWeight: 600, fontFamily: "monospace" }}>
              {doc.document_code || "—"}
            </div>
          </div>
          <div>
            <div className="qms-muted" style={{ fontSize: 11.5 }}>Document Type</div>
            <div style={{ fontWeight: 600 }}>{formatEnumLabel(doc.document_type)}</div>
          </div>
          <div>
            <div className="qms-muted" style={{ fontSize: 11.5 }}>Site Scope</div>
            <div>{siteLabel}</div>
          </div>
          <div>
            <div className="qms-muted" style={{ fontSize: 11.5 }}>Total Versions</div>
            <div style={{ fontWeight: 700 }}>{sortedVersions.length}</div>
          </div>
          <div>
            <div className="qms-muted" style={{ fontSize: 11.5 }}>Created At</div>
            <div>{formatDate(doc.created_at)}</div>
          </div>
          <div>
            <div className="qms-muted" style={{ fontSize: 11.5 }}>Updated At</div>
            <div>{formatDate(doc.updated_at)}</div>
          </div>
          <div>
            <div className="qms-muted" style={{ fontSize: 11.5 }}>Document ID</div>
            <div style={{ fontSize: 12, fontFamily: "monospace" }}>{doc.id}</div>
          </div>
        </div>

        {doc.metadata_json && Object.keys(doc.metadata_json).length > 0 && (
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--c-202a42)" }}>
            <div className="qms-muted" style={{ fontSize: 11.5, marginBottom: 6 }}>
              Custom Metadata
            </div>
            <pre
              style={{
                margin: 0,
                padding: 12,
                borderRadius: 8,
                background: "var(--c-0d1726)",
                border: "1px solid var(--c-30415a)",
                fontSize: 12,
                overflowX: "auto",
              }}
            >
              {JSON.stringify(doc.metadata_json, null, 2)}
            </pre>
          </div>
        )}
      </div>

      {/* Document Versions Table */}
      <div className="qms-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Document Versions ({sortedVersions.length})</h3>
        </div>

        {sortedVersions.length === 0 ? (
          <EmptyState
            title="No versions uploaded yet"
            description="Upload a file version to enable downloads and OCR extraction."
          />
        ) : (
          <div className="qms-table-wrap">
            <table className="qms-table">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>File</th>
                  <th>SHA-256</th>
                  <th>Scan Status</th>
                  <th>Approval</th>
                  <th>Uploaded</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedVersions.map((ver) => {
                  const ocrState = ocrByVersion[ver.id];
                  const isPolling =
                    ocrState?.job?.status === "QUEUED" || ocrState?.job?.status === "RUNNING";
                  return (
                    <tr key={ver.id}>
                      <td>
                        <div style={{ fontWeight: 700, color: "var(--c-d0bdff)" }}>
                          v{ver.version_number}
                        </div>
                        <div className="qms-muted" style={{ fontSize: 11.5 }}>
                          {ver.version_label}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{ver.original_filename}</div>
                        <div className="qms-muted" style={{ fontSize: 11.5 }}>
                          {ver.mime_type} · {formatBytes(ver.byte_size)}
                        </div>
                      </td>
                      <td>
                        <span
                          style={{ fontFamily: "monospace", fontSize: 11.5 }}
                          title={ver.checksum_sha256}
                        >
                          {ver.checksum_sha256 ? `${ver.checksum_sha256.slice(0, 14)}…` : "—"}
                        </span>
                      </td>
                      <td>
                        <StatusBadge status={ver.scan_status} />
                      </td>
                      <td>
                        <StatusBadge status={ver.approval_status} />
                      </td>
                      <td>
                        <span className="qms-muted">{formatDate(ver.created_at)}</span>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {canDownload && (
                            <button
                              type="button"
                              className="qms-btn qms-btn-sm qms-btn-secondary"
                              disabled={downloadingId === ver.id}
                              onClick={() => handleDownload(ver)}
                            >
                              {downloadingId === ver.id ? "Downloading..." : "Download"}
                            </button>
                          )}
                          {canUpload && (
                            <button
                              type="button"
                              className="qms-btn qms-btn-sm qms-btn-primary"
                              disabled={ocrState?.triggering || isPolling}
                              onClick={() => handleTriggerOcr(ver)}
                              title={
                                ver.scan_status !== "CLEAN"
                                  ? "Only CLEAN document versions can be extracted."
                                  : "Run OCR extraction on this version"
                              }
                            >
                              {ocrState?.triggering
                                ? "Queuing..."
                                : isPolling
                                ? "Extracting..."
                                : "Extract OCR"}
                            </button>
                          )}
                          {ocrState?.job && (
                            <button
                              type="button"
                              className="qms-btn qms-btn-sm"
                              onClick={() => setActiveOcrVersionId(ver.id)}
                            >
                              View OCR ({ocrState.job.status})
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* OCR Extraction Panel */}
      {(activeOcrVersionId || versionsWithOcr.length > 0) && (
        <div className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div>
              <h3 style={{ margin: 0 }}>OCR Extraction Results</h3>
              {activeOcrVersion && (
                <span className="qms-muted">
                  Version v{activeOcrVersion.version_number} ({activeOcrVersion.version_label}) ·{" "}
                  {activeOcrVersion.original_filename}
                </span>
              )}
            </div>

            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              {versionsWithOcr.length > 1 && (
                <select
                  className="qms-select"
                  style={{ width: "auto" }}
                  value={activeOcrVersionId || ""}
                  onChange={(e) => setActiveOcrVersionId(e.target.value)}
                >
                  {versionsWithOcr.map((v) => (
                    <option key={v.id} value={v.id}>
                      v{v.version_number} ({v.version_label})
                    </option>
                  ))}
                </select>
              )}

              {activeJob && (
                <button
                  type="button"
                  className="qms-btn qms-btn-sm qms-btn-secondary"
                  disabled={activeOcrState?.refreshing}
                  onClick={() => handleRefreshJob(activeOcrVersionId, activeJob.id)}
                >
                  {activeOcrState?.refreshing ? "Refreshing..." : "↻ Refresh Job"}
                </button>
              )}
            </div>
          </div>

          <ErrorBanner
            error={activeOcrState?.error}
            onDismiss={() =>
              setOcrByVersion((prev) => ({
                ...prev,
                [activeOcrVersionId]: { ...(prev[activeOcrVersionId] || {}), error: null },
              }))
            }
          />

          {activeOcrState?.triggering && !activeJob && (
            <Spinner label="Submitting OCR extraction job..." />
          )}

          {activeJob && (
            <>
              <div
                style={{
                  display: "flex",
                  gap: 16,
                  flexWrap: "wrap",
                  alignItems: "center",
                  padding: "12px 14px",
                  borderRadius: 10,
                  background: "var(--c-0d1726)",
                  border: "1px solid var(--c-30415a)",
                }}
              >
                <div>
                  <div className="qms-muted" style={{ fontSize: 11 }}>Job Status</div>
                  <div style={{ marginTop: 4, display: "flex", alignItems: "center", gap: 8 }}>
                    <StatusBadge status={activeJob.status} />
                    {(activeJob.status === "QUEUED" || activeJob.status === "RUNNING") && (
                      <Spinner inline label="Polling every 2.5s..." />
                    )}
                  </div>
                </div>
                <div>
                  <div className="qms-muted" style={{ fontSize: 11 }}>Job ID</div>
                  <div style={{ fontFamily: "monospace", fontSize: 12 }}>{activeJob.id}</div>
                </div>
                <div>
                  <div className="qms-muted" style={{ fontSize: 11 }}>Extractor</div>
                  <div style={{ fontSize: 12.5 }}>
                    {activeJob.extractor} ({activeJob.extractor_version})
                  </div>
                </div>
                <div>
                  <div className="qms-muted" style={{ fontSize: 11 }}>Started</div>
                  <div style={{ fontSize: 12.5 }}>{formatDate(activeJob.started_at)}</div>
                </div>
                <div>
                  <div className="qms-muted" style={{ fontSize: 11 }}>Finished</div>
                  <div style={{ fontSize: 12.5 }}>{formatDate(activeJob.finished_at)}</div>
                </div>
                {activeJob.error_code && (
                  <div>
                    <div className="qms-muted" style={{ fontSize: 11 }}>Error Code</div>
                    <div style={{ color: "#ff949e", fontFamily: "monospace", fontSize: 12 }}>
                      {activeJob.error_code}
                    </div>
                  </div>
                )}
              </div>

              {activeJob.status === "COMPLETED" && (
                <div>
                  {(!activeJob.extracted_contents || activeJob.extracted_contents.length === 0) ? (
                    <EmptyState
                      title="No text extracted"
                      description="OCR extraction completed, but no text pages were found in this document."
                    />
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      {activeJob.extracted_contents.map((pageContent) => (
                        <div
                          key={pageContent.id}
                          style={{
                            padding: 14,
                            borderRadius: 10,
                            background: "var(--c-0d1726)",
                            border: "1px solid var(--c-30415a)",
                            display: "flex",
                            flexDirection: "column",
                            gap: 8,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: 8,
                            }}
                          >
                            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                              <strong style={{ color: "var(--c-d0bdff)" }}>
                                Page {pageContent.page_number}
                              </strong>
                              {pageContent.section_ref && (
                                <span className="qms-badge qms-badge-neutral">
                                  Section: {pageContent.section_ref}
                                </span>
                              )}
                            </div>
                            {pageContent.extraction_confidence != null && (
                              <span className="qms-badge qms-badge-info">
                                Confidence: {Number(pageContent.extraction_confidence).toFixed(2)}
                              </span>
                            )}
                          </div>

                          <div
                            style={{
                              whiteSpace: "pre-wrap",
                              fontSize: 12.5,
                              lineHeight: 1.55,
                              maxHeight: 280,
                              overflowY: "auto",
                              padding: 10,
                              borderRadius: 8,
                              background: "var(--c-111d2e)",
                            }}
                          >
                            {pageContent.text || "—"}
                          </div>

                          {pageContent.structured_data_json &&
                            Object.keys(pageContent.structured_data_json).length > 0 && (
                              <div>
                                <div className="qms-muted" style={{ fontSize: 11, marginBottom: 4 }}>
                                  Structured Data
                                </div>
                                <pre
                                  style={{
                                    margin: 0,
                                    padding: 10,
                                    borderRadius: 8,
                                    background: "var(--c-111d2e)",
                                    fontSize: 11.5,
                                    overflowX: "auto",
                                  }}
                                >
                                  {JSON.stringify(pageContent.structured_data_json, null, 2)}
                                </pre>
                              </div>
                            )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Add Document Version Modal */}
      {versionModalOpen && canUpload && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !uploadingVersion) setVersionModalOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-ver-title"
            onSubmit={handleUploadVersionSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="add-ver-title" style={{ margin: 0 }}>
                Upload New Version
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={uploadingVersion}
                onClick={() => setVersionModalOpen(false)}
              >
                ×
              </button>
            </div>

            <ErrorBanner error={versionError} onDismiss={() => setVersionError(null)} />

            <div className="qms-field">
              <label htmlFor="doc-ver-file">File * (PDF, JPEG, PNG, TIFF · max 10 MB)</label>
              <input
                id="doc-ver-file"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.tif,.tiff"
                className="qms-input"
                onChange={handleVersionFileChange}
                required
              />
              {versionFile && (
                <span className="qms-muted" style={{ fontSize: 11.5 }}>
                  Selected: {versionFile.name} ({formatBytes(versionFile.size)})
                </span>
              )}
            </div>

            <div className="qms-field">
              <label htmlFor="doc-ver-label">Version Label (optional)</label>
              <input
                id="doc-ver-label"
                className="qms-input"
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder="e.g. v2.0-final"
                maxLength={50}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={uploadingVersion}
                onClick={() => setVersionModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={uploadingVersion}>
                {uploadingVersion ? "Uploading..." : "Upload Version"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
