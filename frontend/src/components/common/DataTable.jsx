import React from "react";
import Spinner from "./Spinner";
import EmptyState from "./EmptyState";

export default function DataTable({
  columns = [],
  data = [],
  total = 0,
  page = 1,
  pageSize = 20,
  onPageChange,
  loading = false,
  emptyTitle = "No records found",
  emptyDescription = "Try adjusting your filters or create a new record.",
  onRowClick,
  rowKey = "id",
}) {
  const totalPages = Math.max(1, Math.ceil((total || 0) / Math.max(1, pageSize)));

  if (loading) {
    return <Spinner label="Loading records..." />;
  }

  if (!data || data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div>
      <div className="qms-table-wrap">
        <table className="qms-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key || col.label}>{col.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, idx) => {
              const key = typeof rowKey === "function" ? rowKey(row) : row[rowKey] || idx;
              return (
                <tr
                  key={key}
                  className={onRowClick ? "clickable" : ""}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                >
                  {columns.map((col) => (
                    <td key={col.key || col.label}>
                      {col.render ? col.render(row) : row[col.key] ?? "—"}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {onPageChange && (
        <div className="qms-pagination">
          <span>
            Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
          </span>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button
              type="button"
              className="qms-btn qms-btn-sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              ← Prev
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="qms-btn qms-btn-sm"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              Next →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
