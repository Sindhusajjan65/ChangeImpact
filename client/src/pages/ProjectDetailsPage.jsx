import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Activity, Network, Play, Trash2 } from 'lucide-react';
import FileTree from '../components/FileTree';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import ConfirmationModal from '../components/ConfirmationModal';
import {
  analyzeProjectRequest,
  deleteProjectRequest,
  getProjectByIdRequest,
} from '../services/api';

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function ProjectDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [fileTree, setFileTree] = useState([]);
  const [fileFilter, setFileFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function loadDetails() {
    setLoading(true);
    setError('');
    try {
      const result = await getProjectByIdRequest(id);
      setProject(result.data.project);
      setFileTree(result.data.fileTree || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load project details.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetails();
  }, [id]);

  async function handleRunAnalysis() {
    setAnalyzing(true);
    setError('');
    setStatusMessage('');
    try {
      const result = await analyzeProjectRequest(id);
      const summary = result.data?.summary || {};
      setStatusMessage(
        `Analysis complete: ${summary.parsedFilesCount || 0} file(s) parsed, ${summary.totalDependencies || 0} dependency relationship(s) saved.`
      );
      await loadDetails();
    } catch (err) {
      setError(err.response?.data?.message || 'Source-code analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  }

  function filterTreeNodes(nodes, term) {
    if (!term) return nodes;
    const lower = term.toLowerCase();

    return nodes.reduce((acc, node) => {
      if (node.type === 'directory') {
        const filteredChildren = filterTreeNodes(node.children || [], lower);
        if (filteredChildren.length > 0 || node.name.toLowerCase().includes(lower)) {
          acc.push({ ...node, children: filteredChildren });
        }
      } else if (node.name.toLowerCase().includes(lower) || node.path.toLowerCase().includes(lower)) {
        acc.push(node);
      }
      return acc;
    }, []);
  }

  async function handleConfirmDelete() {
    setDeleting(true);
    setError('');
    try {
      await deleteProjectRequest(id);
      navigate('/projects', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete project.');
      setShowDeleteModal(false);
    } finally {
      setDeleting(false);
    }
  }

  const visibleTree = filterTreeNodes(fileTree, fileFilter.trim());
  const summary = project?.analysisSummary;

  return (
    <div className="page-inner">
      <div className="breadcrumb">
        <Link to="/projects" className="auth-link">← Back to My Projects</Link>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading project details and file structure..." />
      ) : error && !project ? (
        <section className="card">
          <ErrorMessage message={error} />
          <Link to="/projects" className="btn btn-secondary">
            Return to My Projects
          </Link>
        </section>
      ) : (
        <>
          <div className="page-header-row">
            <div className="hero hero-tight">
              <div className="brand-row brand-row-tight">
                <h2>{project.projectName}</h2>
                <span
                  className={`badge ${
                    project.projectStatus === 'analyzed' ? 'badge-ok' : 'badge-info'
                  }`}
                >
                  {project.projectStatus}
                </span>
              </div>
              <p className="subtitle">
                {project.description || 'No description provided for this project.'}
              </p>
            </div>

            <div className="header-actions">
              <button
                type="button"
                className="btn"
                onClick={handleRunAnalysis}
                disabled={analyzing}
              >
                <Play size={15} />
                <span>
                  {analyzing
                    ? 'Analyzing...'
                    : project.projectStatus === 'analyzed'
                    ? 'Re-analyze Code'
                    : 'Run Code Analysis'}
                </span>
              </button>
              <Link to={`/graph?projectId=${project.id}`} className="btn btn-secondary">
                <Network size={15} />
                <span>Dependency Graph</span>
              </Link>
              <Link to={`/impact?projectId=${project.id}`} className="btn btn-secondary">
                <Activity size={15} />
                <span>Impact Analysis</span>
              </Link>
              <button
                type="button"
                className="btn btn-danger-outline"
                onClick={() => setShowDeleteModal(true)}
              >
                <Trash2 size={15} />
                <span>Delete</span>
              </button>
            </div>
          </div>

          <ErrorMessage message={error} />
          {statusMessage && <div className="alert alert-success">{statusMessage}</div>}

          <section className="stats-grid">
            <div className="stat-card">
              <span className="stat-label">Extracted Files</span>
              <strong className="stat-value">{project.fileCount}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">JS / TS Source Files</span>
              <strong className="stat-value">{project.supportedFileCount}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Excluded Entries</span>
              <strong className="stat-value">{project.excludedEntriesCount}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Extracted Size</span>
              <strong className="stat-value">{formatBytes(project.totalSizeBytes)}</strong>
            </div>
          </section>

          {summary && summary.lastAnalyzedAt && (
            <section className="card section-gap">
              <div className="card-header">
                <h3>Latest Analysis Summary</h3>
                <span className="muted small-text">
                  Last analyzed: {new Date(summary.lastAnalyzedAt).toLocaleString()}
                </span>
              </div>

              <div className="stats-grid stats-grid-tight">
                <div className="stat-mini">
                  <span className="stat-label">Parsed Files</span>
                  <strong>{summary.parsedFilesCount}</strong>
                </div>
                <div className="stat-mini">
                  <span className="stat-label">Dependencies</span>
                  <strong>{summary.totalDependencies}</strong>
                </div>
                <div className="stat-mini">
                  <span className="stat-label">Parsing Errors</span>
                  <strong>{summary.parsingErrorCount}</strong>
                </div>
                <div className="stat-mini">
                  <span className="stat-label">Unresolved Imports</span>
                  <strong>{summary.unresolvedCount}</strong>
                </div>
                <div className="stat-mini">
                  <span className="stat-label">External Packages</span>
                  <strong>{summary.externalPackagesCount}</strong>
                </div>
              </div>

              {summary.parsingErrors?.length > 0 && (
                <div className="detail-list-box">
                  <strong className="text-warn">Parsing Errors:</strong>
                  <ul>
                    {summary.parsingErrors.map((err, i) => (
                      <li key={i} className="mono-inline">
                        {err.filePath}: {err.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {summary.unresolvedDependencies?.length > 0 && (
                <div className="detail-list-box">
                  <strong>Unresolved Relative Imports:</strong>
                  <ul>
                    {summary.unresolvedDependencies.map((item, i) => (
                      <li key={i} className="mono-inline">
                        {item.filePath} → {item.importSpecifier}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          <section className="card note-banner">
            <strong>Archive:</strong> {project.originalFileName} &nbsp;·&nbsp;{' '}
            <strong>Uploaded:</strong> {new Date(project.uploadDate).toLocaleString()}
          </section>

          <section className="card">
            <div className="card-header">
              <h2>Project File Structure</h2>
              <input
                type="search"
                className="inline-search"
                placeholder="Filter files..."
                value={fileFilter}
                onChange={(e) => setFileFilter(e.target.value)}
                aria-label="Filter files by name"
              />
            </div>

            <FileTree tree={visibleTree} />
          </section>

          <ConfirmationModal
            isOpen={showDeleteModal}
            title="Delete Project"
            message={`Are you sure you want to delete "${project.projectName}"? This permanently removes the project record, extracted files, stored dependencies, and saved reports.`}
            confirmLabel="Delete Project"
            busy={deleting}
            onConfirm={handleConfirmDelete}
            onCancel={() => !deleting && setShowDeleteModal(false)}
          />
        </>
      )}
    </div>
  );
}

export default ProjectDetailsPage;
