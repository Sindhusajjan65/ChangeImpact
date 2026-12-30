import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Network, Upload } from 'lucide-react';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import ConfirmationModal from '../components/ConfirmationModal';
import { deleteProjectRequest, getProjectsRequest } from '../services/api';

function MyProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [projectToDelete, setProjectToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function loadProjects(searchQuery = '') {
    setLoading(true);
    setError('');
    try {
      const result = await getProjectsRequest(searchQuery);
      setProjects(result.data?.projects || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load your projects.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      loadProjects(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  async function handleConfirmDelete() {
    if (!projectToDelete) return;
    setDeleting(true);
    setError('');

    try {
      await deleteProjectRequest(projectToDelete.id);
      setProjects((prev) => prev.filter((p) => p.id !== projectToDelete.id));
      setProjectToDelete(null);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete the project.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="page-inner">
      <div className="page-header-row">
        <div className="hero hero-tight">
          <h2>My Projects</h2>
          <p className="subtitle">
            Manage your uploaded repositories, run source-code analysis, and inspect dependencies.
          </p>
        </div>

        <Link to="/projects/upload" className="btn">
          <Upload size={16} />
          <span>Upload Project</span>
        </Link>
      </div>

      <div className="search-bar">
        <input
          type="search"
          placeholder="Search projects by name..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search projects by name"
        />
      </div>

      <ErrorMessage message={error} />

      {loading ? (
        <LoadingSpinner label="Loading your projects..." />
      ) : projects.length === 0 ? (
        <section className="card empty-state">
          <h3>{search.trim() ? 'No matching projects found' : 'No projects uploaded yet'}</h3>
          <p className="muted">
            {search.trim()
              ? `No projects match "${search.trim()}". Try a different keyword.`
              : 'Upload a ZIP archive of a JavaScript or TypeScript project to get started.'}
          </p>
          {!search.trim() && (
            <Link to="/projects/upload" className="btn">
              Upload Your First Project
            </Link>
          )}
        </section>
      ) : (
        <main className="grid projects-grid">
          {projects.map((project) => (
            <article key={project.id} className="card project-card">
              <div className="project-card-top">
                <h3>{project.projectName}</h3>
                <span
                  className={`badge ${
                    project.projectStatus === 'analyzed' ? 'badge-ok' : 'badge-info'
                  }`}
                >
                  {project.projectStatus}
                </span>
              </div>

              <p className="project-desc">
                {project.description || 'No description provided.'}
              </p>

              <div className="project-meta">
                <span><strong>Archive:</strong> {project.originalFileName}</span>
                <span><strong>Total files:</strong> {project.fileCount}</span>
                <span><strong>JS/TS files:</strong> {project.supportedFileCount}</span>
                <span>
                  <strong>Deps:</strong>{' '}
                  {project.analysisSummary?.totalDependencies ?? 0}
                </span>
                <span>
                  <strong>Uploaded:</strong>{' '}
                  {new Date(project.uploadDate).toLocaleDateString()}
                </span>
              </div>

              <div className="project-actions">
                <Link to={`/projects/${project.id}`} className="btn">
                  Details
                </Link>
                <Link
                  to={`/graph?projectId=${project.id}`}
                  className="btn btn-secondary"
                  title="Open dependency graph"
                >
                  <Network size={15} />
                  <span>Graph</span>
                </Link>
                <Link
                  to={`/impact?projectId=${project.id}`}
                  className="btn btn-secondary"
                  title="Run impact analysis"
                >
                  <Activity size={15} />
                  <span>Impact</span>
                </Link>
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  onClick={() => setProjectToDelete(project)}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </main>
      )}

      <ConfirmationModal
        isOpen={Boolean(projectToDelete)}
        title="Delete Project"
        message={
          projectToDelete
            ? `Are you sure you want to delete "${projectToDelete.projectName}"? This permanently removes the project record, extracted files, stored dependencies, and saved analysis reports.`
            : ''
        }
        confirmLabel="Delete Project"
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setProjectToDelete(null)}
      />
    </div>
  );
}

export default MyProjectsPage;
