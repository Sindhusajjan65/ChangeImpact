import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Activity, AlertTriangle, Trash2 } from 'lucide-react';
import RiskBadge from '../components/RiskBadge';
import RiskScore from '../components/RiskScore';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import ConfirmationModal from '../components/ConfirmationModal';
import { deleteReportRequest, getReportByIdRequest } from '../services/api';

function ReportDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadReport() {
      setLoading(true);
      setError('');
      try {
        const res = await getReportByIdRequest(id);
        if (active) setReport(res.data?.report || null);
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message || 'Failed to load analysis report.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadReport();
    return () => {
      active = false;
    };
  }, [id]);

  async function handleConfirmDelete() {
    setDeleting(true);
    try {
      await deleteReportRequest(id);
      navigate('/reports', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete report.');
      setShowDelete(false);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="page-inner">
      <div className="breadcrumb">
        <Link to="/reports" className="auth-link">← Back to Analysis Reports</Link>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading analysis report..." />
      ) : error && !report ? (
        <section className="card">
          <ErrorMessage message={error} />
          <Link to="/reports" className="btn btn-secondary">
            Return to Reports
          </Link>
        </section>
      ) : (
        <>
          <div className="page-header-row">
            <div className="hero hero-tight">
              <div className="brand-row brand-row-tight">
                <h2 className="mono-heading">{report.changedFile}</h2>
                <RiskBadge level={report.riskLevel} />
              </div>
              <p className="subtitle">
                Project: <strong>{report.projectName || 'Project'}</strong> · Analyzed on{' '}
                {new Date(report.createdAt).toLocaleString()}
              </p>
            </div>

            <div className="header-actions">
              <Link
                to={`/graph?projectId=${report.projectId}`}
                className="btn btn-secondary"
              >
                View Graph
              </Link>
              <button
                type="button"
                className="btn btn-danger-outline"
                onClick={() => setShowDelete(true)}
              >
                <Trash2 size={15} />
                <span>Delete Report</span>
              </button>
            </div>
          </div>

          <ErrorMessage message={error} />

          <section className="stats-grid">
            <div className="stat-card">
              <span className="stat-label">Total Source Files</span>
              <strong className="stat-value">{report.totalFiles}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Total Dependencies</span>
              <strong className="stat-value">{report.totalDependencies}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Direct Dependents</span>
              <strong className="stat-value text-high">{report.directDependents.length}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Indirect Dependents</span>
              <strong className="stat-value text-med">{report.indirectDependents.length}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Max Depth</span>
              <strong className="stat-value">{report.maxDepth}</strong>
            </div>
          </section>

          <section className="grid section-gap">
            <div className="card">
              <h3>Heuristic Risk Score</h3>
              <RiskScore
                score={report.riskScore}
                level={report.riskLevel}
                scoreBreakdown={report.scoreBreakdown}
                disclaimer={report.disclaimer}
              />
            </div>

            <div className="card">
              <h3>Risk Explanations</h3>
              <ul className="reason-list">
                {report.riskReasons.map((reason, idx) => (
                  <li key={idx}>
                    <AlertTriangle size={15} className="reason-icon" />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>

              <h4 className="subhead">Suggested Files for Review</h4>
              <div className="chip-list">
                {report.suggestedReviewFiles.map((file) => (
                  <span key={file} className="mono-chip">{file}</span>
                ))}
              </div>
            </div>
          </section>

          <section className="card section-gap">
            <h3>Affected Files &amp; Dependency Paths</h3>
            {report.affectedFiles.length === 0 ? (
              <div className="empty-inline">
                No dependent files were impacted by static dependency analysis.
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>File</th>
                      <th>Type</th>
                      <th>Depth</th>
                      <th>Dependency Path</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.affectedFiles.map((item) => (
                      <tr key={item.file}>
                        <td className="mono-cell">{item.file}</td>
                        <td>
                          <span
                            className={`badge ${
                              item.impactType === 'direct' ? 'risk-high' : 'risk-medium'
                            }`}
                          >
                            {item.impactType}
                          </span>
                        </td>
                        <td>{item.depth}</td>
                        <td className="mono-cell path-cell">{item.path.join(' → ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-header">
              <h3>Suggested Testing Areas</h3>
              <span className="muted small-text">Suggested checks — not verified test runs</span>
            </div>
            <ul className="recommendation-list">
              {report.testingRecommendations.map((rec, idx) => (
                <li key={idx}>
                  <Activity size={15} className="rec-icon" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </section>

          <ConfirmationModal
            isOpen={showDelete}
            title="Delete Report"
            message={`Are you sure you want to delete the report for "${report.changedFile}"?`}
            confirmLabel="Delete Report"
            busy={deleting}
            onConfirm={handleConfirmDelete}
            onCancel={() => !deleting && setShowDelete(false)}
          />
        </>
      )}
    </div>
  );
}

export default ReportDetailsPage;
