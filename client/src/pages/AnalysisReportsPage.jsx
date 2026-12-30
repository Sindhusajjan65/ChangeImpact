import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GitCompareArrows, Activity } from 'lucide-react';
import ReportTable from '../components/ReportTable';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import ConfirmationModal from '../components/ConfirmationModal';
import { deleteReportRequest, getReportsRequest } from '../services/api';

function AnalysisReportsPage() {
  const navigate = useNavigate();

  const [reports, setReports] = useState([]);
  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reportToDelete, setReportToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function loadReports() {
    setLoading(true);
    setError('');
    try {
      const res = await getReportsRequest({
        riskLevel: riskFilter,
        sort: sortBy,
      });
      setReports(res.data?.reports || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load analysis reports.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReports();
  }, [riskFilter, sortBy]);

  function handleToggleSelect(reportId) {
    setSelectedIds((prev) => {
      if (prev.includes(reportId)) return prev.filter((id) => id !== reportId);
      if (prev.length >= 2) return prev;
      return [...prev, reportId];
    });
  }

  function handleCompare() {
    if (selectedIds.length !== 2) return;
    navigate(`/reports/compare?a=${selectedIds[0]}&b=${selectedIds[1]}`);
  }

  async function handleConfirmDelete() {
    if (!reportToDelete) return;
    setDeleting(true);
    setError('');
    try {
      await deleteReportRequest(reportToDelete.id);
      setReports((prev) => prev.filter((r) => r.id !== reportToDelete.id));
      setSelectedIds((prev) => prev.filter((id) => id !== reportToDelete.id));
      setReportToDelete(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete the report.');
    } finally {
      setDeleting(false);
    }
  }

  const normalizedSearch = search.trim().toLowerCase();
  const visibleReports = reports.filter((r) => {
    if (!normalizedSearch) return true;
    return (
      (r.changedFile || '').toLowerCase().includes(normalizedSearch) ||
      (r.projectName || '').toLowerCase().includes(normalizedSearch)
    );
  });

  return (
    <div className="page-inner">
      <div className="page-header-row">
        <div className="hero hero-tight">
          <h2>Analysis Reports</h2>
          <p className="subtitle">
            Browse, filter, delete, or select any two saved impact analyses to compare side by side.
          </p>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={selectedIds.length !== 2}
            onClick={handleCompare}
          >
            <GitCompareArrows size={16} />
            <span>Compare Selected ({selectedIds.length}/2)</span>
          </button>
          <Link to="/impact" className="btn">
            <Activity size={16} />
            <span>New Analysis</span>
          </Link>
        </div>
      </div>

      <section className="card section-gap">
        <div className="filters-row">
          <input
            type="search"
            className="filter-search"
            placeholder="Search by file or project name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search reports"
          />

          <select
            className="select-input"
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            aria-label="Filter by risk level"
          >
            <option value="All">All Risk Levels</option>
            <option value="High">High Risk</option>
            <option value="Medium">Medium Risk</option>
            <option value="Low">Low Risk</option>
          </select>

          <select
            className="select-input"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort reports"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="highestRisk">Highest Risk Score</option>
            <option value="lowestRisk">Lowest Risk Score</option>
          </select>
        </div>

        <ErrorMessage message={error} />

        {loading ? (
          <LoadingSpinner label="Loading saved analysis reports..." />
        ) : reports.length === 0 && riskFilter === 'All' ? (
          <div className="empty-state">
            <h3>No analysis reports yet</h3>
            <p className="muted">
              Run an impact analysis on any uploaded project to create your first saved report.
            </p>
            <Link to="/impact" className="btn">
              Run Impact Analysis
            </Link>
          </div>
        ) : (
          <ReportTable
            reports={visibleReports}
            selectedIds={selectedIds}
            onToggleSelect={handleToggleSelect}
            onDelete={(r) => setReportToDelete(r)}
          />
        )}
      </section>

      <ConfirmationModal
        isOpen={Boolean(reportToDelete)}
        title="Delete Report"
        message={
          reportToDelete
            ? `Are you sure you want to delete the analysis report for "${reportToDelete.changedFile}"?`
            : ''
        }
        confirmLabel="Delete Report"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setReportToDelete(null)}
      />
    </div>
  );
}

export default AnalysisReportsPage;
