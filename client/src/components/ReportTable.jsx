import { Link } from 'react-router-dom';
import { Eye, Trash2 } from 'lucide-react';
import RiskBadge from './RiskBadge';

/**
 * Reusable table for displaying saved analysis reports with selection checkboxes
 * for side-by-side comparison.
 */
function ReportTable({
  reports = [],
  selectedIds = [],
  onToggleSelect,
  onDelete,
  selectable = true,
}) {
  if (!reports || reports.length === 0) {
    return (
      <div className="empty-inline">
        No analysis reports match the current filters.
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {selectable && <th className="col-check">Compare</th>}
            <th>Project</th>
            <th>Changed File</th>
            <th>Affected</th>
            <th>Risk</th>
            <th>Date</th>
            <th className="col-actions">Actions</th>
          </tr>
        </thead>
        <tbody>
          {reports.map((report) => {
            const isSelected = selectedIds.includes(report.id);
            const disableSelect = !isSelected && selectedIds.length >= 2;

            return (
              <tr key={report.id}>
                {selectable && (
                  <td className="col-check">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={disableSelect}
                      onChange={() => onToggleSelect(report.id)}
                      aria-label={`Select report for ${report.changedFile} to compare`}
                    />
                  </td>
                )}
                <td>{report.projectName || 'Project'}</td>
                <td className="mono-cell" title={report.changedFile}>
                  {report.changedFile}
                </td>
                <td>
                  <span className="affected-pill">
                    {report.totalAffectedFiles} file{report.totalAffectedFiles === 1 ? '' : 's'}
                  </span>
                </td>
                <td>
                  <div className="risk-cell">
                    <strong className="risk-num">{report.riskScore}</strong>
                    <RiskBadge level={report.riskLevel} />
                  </div>
                </td>
                <td className="muted-cell">
                  {new Date(report.createdAt).toLocaleString()}
                </td>
                <td className="col-actions">
                  <div className="table-actions">
                    <Link
                      to={`/reports/${report.id}`}
                      className="icon-action"
                      title="View report details"
                    >
                      <Eye size={16} />
                    </Link>
                    {onDelete && (
                      <button
                        type="button"
                        className="icon-action danger"
                        title="Delete report"
                        onClick={() => onDelete(report)}
                      >
                        <Trash2 size={16} />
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
  );
}

export default ReportTable;
