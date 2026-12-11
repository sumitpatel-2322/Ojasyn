import React, { useState } from "react";
import { uploadAttachment } from "../../../api/complaints";
import { secureDownload } from "../../../api/client";
import FileUploader from "../../../components/common/FileUploader";
import StatusBadge from "../../../components/common/StatusBadge";
import { PermissionGate } from "../../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../../components/common/Toast";

export default function AttachmentsTab({ complaint, onReload }) {
  const toast = useToast();
  const [isExternalVisible, setIsExternalVisible] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);

  const handleUpload = async (file, caption) => {
    setUploading(true);
    setError(null);
    try {
      await uploadAttachment(complaint.id, file, {
        caption,
        is_external_visible: isExternalVisible,
      });
      toast.success(`Uploaded ${file.name}.`);
      await onReload();
    } catch (err) {
      setError(err);
    } finally {
      setUploading(false);
    }
  };

  const attachments = complaint.attachments || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <ErrorBanner error={error} onReload={onReload} onDismiss={() => setError(null)} />

      <PermissionGate anyPermissions={["complaint.update", "document.upload"]}>
        <div className="qms-card">
          <h3 style={{ marginTop: 0 }}>Upload Complaint Attachment</h3>
          <div style={{ marginBottom: 12 }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={isExternalVisible}
                onChange={(e) => setIsExternalVisible(e.target.checked)}
              />
              Visible on public tracking portal
            </label>
          </div>
          <FileUploader onUpload={handleUpload} uploading={uploading} buttonLabel="Upload Attachment" />
        </div>
      </PermissionGate>

      <div className="qms-card">
        <h3 style={{ marginTop: 0 }}>Attachments ({attachments.length})</h3>
        {attachments.length === 0 ? (
          <p className="qms-muted" style={{ margin: 0 }}>No attachments uploaded for this complaint.</p>
        ) : (
          <div className="qms-table-wrap">
            <table className="qms-table">
              <thead>
                <tr>
                  <th>Caption</th>
                  <th>Type</th>
                  <th>Visibility</th>
                  <th>Document ID</th>
                  <th>Uploaded</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {attachments.map((att) => (
                  <tr key={att.id}>
                    <td><strong>{att.caption || "Evidence file"}</strong></td>
                    <td><StatusBadge status="ACTIVE" label={att.attachment_type} /></td>
                    <td>
                      <StatusBadge
                        status={att.is_external_visible ? "ACTIVE" : "DRAFT"}
                        label={att.is_external_visible ? "External Visible" : "Internal Only"}
                      />
                    </td>
                    <td style={{ fontFamily: "monospace", fontSize: 11.5 }}>{att.document_id}</td>
                    <td>{new Date(att.created_at).toLocaleString()}</td>
                    <td>
                      <PermissionGate permission="document.read">
                        <button
                          type="button"
                          className="qms-btn qms-btn-sm"
                          onClick={async () => {
                            try {
                              await secureDownload(`/documents/${att.document_id}`);
                            } catch {
                              toast.info(`Document ID: ${att.document_id}`);
                            }
                          }}
                        >
                          Inspect
                        </button>
                      </PermissionGate>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
