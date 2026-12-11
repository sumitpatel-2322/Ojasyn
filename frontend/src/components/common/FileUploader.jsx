import React, { useState } from "react";

const DEFAULT_MIME_ALLOWLIST = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/tiff",
];
const MAX_BYTES = 10 * 1024 * 1024;

export default function FileUploader({
  onUpload,
  accept = ".pdf,.jpg,.jpeg,.png,.tif,.tiff",
  allowedMimeTypes = DEFAULT_MIME_ALLOWLIST,
  maxBytes = MAX_BYTES,
  uploading = false,
  buttonLabel = "Upload File",
}) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [caption, setCaption] = useState("");
  const [error, setError] = useState("");

  const handleFileChange = (e) => {
    setError("");
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size > maxBytes) {
      setError(`File exceeds ${Math.round(maxBytes / (1024 * 1024))} MB limit.`);
      setSelectedFile(null);
      return;
    }
    if (allowedMimeTypes.length > 0 && file.type && !allowedMimeTypes.includes(file.type)) {
      setError("Unsupported file type. Allowed: PDF, JPEG, PNG, TIFF.");
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setError("Please select a file first.");
      return;
    }
    setError("");
    await onUpload?.(selectedFile, caption.trim() || undefined);
    setSelectedFile(null);
    setCaption("");
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <input
          type="file"
          accept={accept}
          onChange={handleFileChange}
          className="qms-input"
          style={{ flex: "1 1 220px" }}
        />
        <input
          type="text"
          placeholder="Caption / description (optional)"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          className="qms-input"
          style={{ flex: "1 1 200px" }}
        />
        <button
          type="submit"
          className="qms-btn qms-btn-primary"
          disabled={!selectedFile || uploading}
        >
          {uploading ? "Uploading..." : buttonLabel}
        </button>
      </div>
      {selectedFile && (
        <span className="qms-muted">
          Selected: {selectedFile.name} ({Math.ceil(selectedFile.size / 1024)} KB)
        </span>
      )}
      {error && <span style={{ color: "#ff949e", fontSize: 12 }}>{error}</span>}
    </form>
  );
}
