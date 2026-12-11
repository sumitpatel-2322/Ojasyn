import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { listDocuments, listOrgSites, uploadDocument } from "../../api/docsSops";
import {
  CONFIDENTIALITY_LEVEL,
  DOCUMENT_STATUS,
  DOCUMENT_TYPE,
  formatEnumLabel,
} from "../../constants/enums";
import DataTable from "../../components/common/DataTable";
import StatusBadge from "../../components/common/StatusBadge";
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

export default function DocumentsListPage() {
  const navigate = useNavigate();
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const canUpload = usePermission("document.upload");
  const canReadSites = usePermission("site.read");
  const orgId = auth.activeOrgId;

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [documentTypeFilter, setDocumentTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [siteIdFilter, setSiteIdFilter] = useState("");
  const [searchFilter, setSearchFilter] = useState("");

  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Upload Document modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [form, setForm] = useState({
    title: "",
    document_type: "SOP",
    document_code: "",
    site_id: "",
    confidentiality: "INTERNAL",
  });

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

  const siteMap = useMemo(() => {
    const map = {};
    sites.forEach((s) => {
      map[s.id] = `${s.site_name} (${s.site_code})`;
    });
    return map;
  }, [sites]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listDocuments({
        document_type: documentTypeFilter || undefined,
        status: statusFilter || undefined,
        site_id: siteIdFilter.trim() || undefined,
        search: searchFilter.trim() || undefined,
        page,
        page_size: pageSize,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [documentTypeFilter, statusFilter, siteIdFilter, searchFilter, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleResetFilters = () => {
    setDocumentTypeFilter("");
    setStatusFilter("");
    setSiteIdFilter("");
    setSearchFilter("");
    setPage(1);
  };

  const openUploadModal = () => {
    setSelectedFile(null);
    setUploadError(null);
    setForm({
      title: "",
      document_type: "SOP",
      document_code: "",
      site_id: "",
      confidentiality: "INTERNAL",
    });
    setUploadOpen(true);
  };

  const handleFileChange = (e) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError("File exceeds the 10 MB maximum upload limit.");
      setSelectedFile(null);
      return;
    }
    if (file.type && !ALLOWED_UPLOAD_MIMES.includes(file.type)) {
      setUploadError("Unsupported file type. Allowed: PDF, JPEG, PNG, TIFF.");
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
    if (!form.title.trim()) {
      const base = file.name.replace(/\.[^/.]+$/, "");
      setForm((f) => ({ ...f, title: base }));
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    setUploadError(null);

    if (!selectedFile) {
      setUploadError("Please select a file to upload.");
      return;
    }
    if (form.title.trim().length < 2) {
      setUploadError("Document title must be at least 2 characters.");
      return;
    }

    const fd = new FormData();
    fd.append("file", selectedFile);
    fd.append("document_type", form.document_type);
    fd.append("title", form.title.trim());
    if (form.document_code.trim()) {
      fd.append("document_code", form.document_code.trim());
    }
    if (form.site_id.trim()) {
      fd.append("site_id", form.site_id.trim());
    }
    if (form.confidentiality) {
      fd.append("confidentiality", form.confidentiality);
    }

    setUploading(true);
    try {
      const created = await uploadDocument(fd);
      toast.success(`Document "${created.title}" uploaded to vault.`);
      setUploadOpen(false);
      await load();
    } catch (err) {
      setUploadError(err);
    } finally {
      setUploading(false);
    }
  };

  const columns = [
    {
      key: "document_code",
      label: "Code",
      render: (row) => (
        <span style={{ fontWeight: 700, color: "var(--c-d0bdff)", fontFamily: "monospace" }}>
          {row.document_code || row.id.slice(0, 8)}
        </span>
      ),
    },
    {
      key: "title",
      label: "Title",
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.title}</div>
          <div className="qms-muted" style={{ fontSize: 11.5 }}>
            {formatEnumLabel(row.document_type)}
          </div>
        </div>
      ),
    },
    {
      key: "confidentiality",
      label: "Confidentiality",
      render: (row) => <StatusBadge status={row.confidentiality} />,
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: "site_id",
      label: "Site",
      render: (row) => (
        <span className="qms-muted">
          {row.site_id ? siteMap[row.site_id] || row.site_id.slice(0, 8) : "Organization-wide"}
        </span>
      ),
    },
    {
      key: "updated_at",
      label: "Updated",
      render: (row) => <span className="qms-muted">{formatDate(row.updated_at)}</span>,
    },
  ];

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">CONTROLLED QUALITY REPOSITORY</div>
          <h1>Document Vault</h1>
          <p>
            Manage controlled GxP documents, SHA-256 verified versions, secure downloads, and OCR text extraction.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <PermissionGate permission="document.upload">
            <button type="button" className="qms-btn qms-btn-primary" onClick={openUploadModal}>
              + Upload Document
            </button>
          </PermissionGate>
        </div>
      </div>

      <ErrorBanner error={error} onReload={load} onDismiss={() => setError(null)} />

      <div className="qms-card">
        <div
          style={{
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            alignItems: "flex-end",
            marginBottom: 16,
          }}
        >
          <div className="qms-field" style={{ minWidth: 200, flex: "1.4 1 200px" }}>
            <label htmlFor="doc-filter-search">Search</label>
            <input
              id="doc-filter-search"
              className="qms-input"
              value={searchFilter}
              onChange={(e) => {
                setSearchFilter(e.target.value);
                setPage(1);
              }}
              placeholder="Title or document code..."
            />
          </div>

          <div className="qms-field" style={{ minWidth: 165, flex: "1 1 165px" }}>
            <label htmlFor="doc-filter-type">Document Type</label>
            <select
              id="doc-filter-type"
              className="qms-select"
              value={documentTypeFilter}
              onChange={(e) => {
                setDocumentTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Types</option>
              {DOCUMENT_TYPE.map((t) => (
                <option key={t} value={t}>
                  {formatEnumLabel(t)}
                </option>
              ))}
            </select>
          </div>

          <div className="qms-field" style={{ minWidth: 150, flex: "1 1 150px" }}>
            <label htmlFor="doc-filter-status">Status</label>
            <select
              id="doc-filter-status"
              className="qms-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              {DOCUMENT_STATUS.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
                </option>
              ))}
            </select>
          </div>

          {canReadSites && sites.length > 0 && (
            <div className="qms-field" style={{ minWidth: 180, flex: "1 1 180px" }}>
              <label htmlFor="doc-filter-site">Site</label>
              <select
                id="doc-filter-site"
                className="qms-select"
                value={siteIdFilter}
                onChange={(e) => {
                  setSiteIdFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Sites</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.site_name} ({s.site_code})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="qms-btn" onClick={handleResetFilters}>
              Reset
            </button>
            <button type="button" className="qms-btn qms-btn-secondary" onClick={load}>
              ↻ Refresh
            </button>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={items}
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          loading={loading}
          emptyTitle="No documents found"
          emptyDescription={
            canUpload
              ? "No documents match the selected filters. Upload a controlled document to get started."
              : "No documents match the selected filters."
          }
          onRowClick={(row) => navigate(`/documents/${row.id}`)}
        />
      </div>

      {uploadOpen && canUpload && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !uploading) setUploadOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-doc-title"
            onSubmit={handleUploadSubmit}
            style={{ width: "min(580px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="upload-doc-title" style={{ margin: 0 }}>
                Upload Controlled Document
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                onClick={() => setUploadOpen(false)}
                disabled={uploading}
                aria-label="Close modal"
              >
                ×
              </button>
            </div>

            <ErrorBanner error={uploadError} onDismiss={() => setUploadError(null)} />

            <div className="qms-field">
              <label htmlFor="doc-upload-file">File * (PDF, JPEG, PNG, TIFF · max 10 MB)</label>
              <input
                id="doc-upload-file"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.tif,.tiff"
                className="qms-input"
                onChange={handleFileChange}
                required
              />
              {selectedFile && (
                <span className="qms-muted" style={{ fontSize: 11.5 }}>
                  Selected: {selectedFile.name} ({Math.ceil(selectedFile.size / 1024)} KB)
                </span>
              )}
            </div>

            <div className="qms-field">
              <label htmlFor="doc-upload-title">Title *</label>
              <input
                id="doc-upload-title"
                className="qms-input"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Document title"
                required
                maxLength={255}
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="doc-upload-type">Document Type *</label>
                <select
                  id="doc-upload-type"
                  className="qms-select"
                  value={form.document_type}
                  onChange={(e) => setForm((f) => ({ ...f, document_type: e.target.value }))}
                >
                  {DOCUMENT_TYPE.map((t) => (
                    <option key={t} value={t}>
                      {formatEnumLabel(t)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="qms-field">
                <label htmlFor="doc-upload-conf">Confidentiality</label>
                <select
                  id="doc-upload-conf"
                  className="qms-select"
                  value={form.confidentiality}
                  onChange={(e) => setForm((f) => ({ ...f, confidentiality: e.target.value }))}
                >
                  {CONFIDENTIALITY_LEVEL.map((c) => (
                    <option key={c} value={c}>
                      {formatEnumLabel(c)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="doc-upload-code">Document Code (optional)</label>
                <input
                  id="doc-upload-code"
                  className="qms-input"
                  value={form.document_code}
                  onChange={(e) => setForm((f) => ({ ...f, document_code: e.target.value }))}
                  placeholder="e.g. DOC-SOP-001"
                  maxLength={80}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="doc-upload-site">Site (optional)</label>
                {canReadSites && sites.length > 0 ? (
                  <select
                    id="doc-upload-site"
                    className="qms-select"
                    value={form.site_id}
                    onChange={(e) => setForm((f) => ({ ...f, site_id: e.target.value }))}
                  >
                    <option value="">Organization-wide</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.site_name} ({s.site_code})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="doc-upload-site"
                    className="qms-input"
                    value={form.site_id}
                    onChange={(e) => setForm((f) => ({ ...f, site_id: e.target.value }))}
                    placeholder="Optional Site UUID"
                  />
                )}
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                onClick={() => setUploadOpen(false)}
                disabled={uploading}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={uploading}>
                {uploading ? "Uploading..." : "Upload Document"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
