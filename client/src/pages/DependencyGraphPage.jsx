import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Activity, Play } from 'lucide-react';
import DependencyGraph, { getVisualImpactSets } from '../components/DependencyGraph';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import {
  analyzeProjectRequest,
  getProjectDependenciesRequest,
  getProjectsRequest,
} from '../services/api';

function DependencyGraphPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialProjectId = searchParams.get('projectId') || '';

  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId);
  const [graphData, setGraphData] = useState(null);
  const [selectedNode, setSelectedNode] = useState('');
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [loadingGraph, setLoadingGraph] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function loadProjects() {
      setLoadingProjects(true);
      try {
        const res = await getProjectsRequest();
        const list = res.data?.projects || [];
        if (!active) return;
        setProjects(list);

        if (!selectedProjectId && list.length > 0) {
          setSelectedProjectId(list[0].id);
        }
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Failed to load projects.');
      } finally {
        if (active) setLoadingProjects(false);
      }
    }
    loadProjects();
    return () => {
      active = false;
    };
  }, []);

  async function loadGraph(projectId) {
    if (!projectId) {
      setGraphData(null);
      return;
    }
    setLoadingGraph(true);
    setError('');
    setSelectedNode('');
    try {
      const res = await getProjectDependenciesRequest(projectId);
      setGraphData(res.data);
    } catch (err) {
      setGraphData(null);
      setError(err.response?.data?.message || 'Failed to load dependency graph.');
    } finally {
      setLoadingGraph(false);
    }
  }

  useEffect(() => {
    if (selectedProjectId) {
      setSearchParams({ projectId: selectedProjectId }, { replace: true });
      loadGraph(selectedProjectId);
    }
  }, [selectedProjectId]);

  async function handleAnalyzeNow() {
    if (!selectedProjectId) return;
    setAnalyzing(true);
    setError('');
    setStatusMsg('');
    try {
      await analyzeProjectRequest(selectedProjectId);
      setStatusMsg('Analysis completed and dependency graph refreshed from MongoDB.');
      await loadGraph(selectedProjectId);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to analyze project.');
    } finally {
      setAnalyzing(false);
    }
  }

  const importsOfSelected = selectedNode
    ? graphData?.reverseAdjacencyList?.[selectedNode] || []
    : [];
  const directDependentsOfSelected = selectedNode
    ? graphData?.adjacencyList?.[selectedNode] || []
    : [];
  const { indirectSet } = getVisualImpactSets(selectedNode, graphData?.adjacencyList || {});
  const indirectDependentsOfSelected = Array.from(indirectSet).sort();

  return (
    <div className="page-inner">
      <div className="page-header-row">
        <div className="hero hero-tight">
          <h2>Dependency Graph</h2>
          <p className="subtitle">
            Interactive visualization of actual file dependencies stored in MongoDB.
            Click any file node to highlight direct and indirect dependents.
          </p>
        </div>

        <div className="header-actions">
          <select
            className="select-input"
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            aria-label="Select project"
          >
            <option value="" disabled>
              Select a project
            </option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.projectName} ({p.supportedFileCount} JS/TS)
              </option>
            ))}
          </select>

          <button
            type="button"
            className="btn"
            onClick={handleAnalyzeNow}
            disabled={!selectedProjectId || analyzing}
          >
            <Play size={15} />
            <span>{analyzing ? 'Analyzing...' : 'Run / Refresh Analysis'}</span>
          </button>
        </div>
      </div>

      <ErrorMessage message={error} />
      {statusMsg && <div className="alert alert-success">{statusMsg}</div>}

      {loadingProjects ? (
        <LoadingSpinner label="Loading projects..." />
      ) : projects.length === 0 ? (
        <section className="card empty-state">
          <h3>No projects available</h3>
          <p className="muted">Upload a project ZIP first to visualize its dependency graph.</p>
          <Link to="/projects/upload" className="btn">
            Upload Project
          </Link>
        </section>
      ) : loadingGraph ? (
        <LoadingSpinner label="Building dependency graph..." />
      ) : (
        <div className="graph-page-layout">
          <section className="card graph-main-card">
            <DependencyGraph
              nodes={graphData?.nodes || []}
              dependencies={graphData?.dependencies || []}
              selectedFile={selectedNode}
              adjacencyList={graphData?.adjacencyList || {}}
              onSelectNode={(filePath) =>
                setSelectedNode((prev) => (prev === filePath ? '' : filePath))
              }
              height={520}
            />
          </section>

          <aside className="card graph-inspector">
            <h3>Node Inspector</h3>
            {!selectedNode ? (
              <p className="muted small-text">
                Select any node in the graph to view its imports, direct dependents, and indirect ripple impact.
              </p>
            ) : (
              <div className="inspector-body">
                <div>
                  <span className="inspector-label">Selected File</span>
                  <div className="mono-box">{selectedNode}</div>
                </div>

                <div>
                  <span className="inspector-label">
                    Depends On / Imports ({importsOfSelected.length})
                  </span>
                  {importsOfSelected.length === 0 ? (
                    <p className="muted small-text">No internal imports.</p>
                  ) : (
                    <ul className="compact-list">
                      {importsOfSelected.map((f) => (
                        <li key={f} className="mono-inline">{f}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <span className="inspector-label text-high">
                    Direct Dependents ({directDependentsOfSelected.length})
                  </span>
                  {directDependentsOfSelected.length === 0 ? (
                    <p className="muted small-text">No files directly depend on this file.</p>
                  ) : (
                    <ul className="compact-list">
                      {directDependentsOfSelected.map((f) => (
                        <li key={f} className="mono-inline">{f}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <span className="inspector-label text-med">
                    Indirect Dependents ({indirectDependentsOfSelected.length})
                  </span>
                  {indirectDependentsOfSelected.length === 0 ? (
                    <p className="muted small-text">No indirect dependents.</p>
                  ) : (
                    <ul className="compact-list">
                      {indirectDependentsOfSelected.map((f) => (
                        <li key={f} className="mono-inline">{f}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <Link
                  to={`/impact?projectId=${selectedProjectId}&file=${encodeURIComponent(selectedNode)}`}
                  className="btn btn-full"
                >
                  <Activity size={16} />
                  <span>Simulate Change Impact</span>
                </Link>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

export default DependencyGraphPage;
