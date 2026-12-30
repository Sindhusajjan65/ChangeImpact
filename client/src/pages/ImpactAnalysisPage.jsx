import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Activity, AlertTriangle, CheckCircle2, FileBarChart2, Play } from 'lucide-react';
import DependencyGraph from '../components/DependencyGraph';
import RiskScore from '../components/RiskScore';
import RiskBadge from '../components/RiskBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import {
  analyzeProjectRequest,
  getProjectDependenciesRequest,
  getProjectFilesRequest,
  getProjectsRequest,
  runImpactAnalysisRequest,
} from '../services/api';

function ImpactAnalysisPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialProjectId = searchParams.get('projectId') || '';
  const initialFile = searchParams.get('file') || '';

  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId);
  const [sourceFiles, setSourceFiles] = useState([]);
  const [fileSearch, setFileSearch] = useState('');
  const [selectedFile, setSelectedFile] = useState(initialFile);
  const [graphData, setGraphData] = useState(null);
  const [report, setReport] = useState(null);
  const [impactFilter, setImpactFilter] = useState('all'); // all | direct | indirect

  const [loadingProjects, setLoadingProjects] = useState(true);
  const [loadingProjectData, setLoadingProjectData] = useState(false);
  const [runningImpact, setRunningImpact] = useState(false);
  const [error, setError] = useState('');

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

  async function loadProjectAssets(projectId) {
    if (!projectId) return;
    setLoadingProjectData(true);
    setError('');
    setReport(null);
    try {
      const [filesRes, depsRes] = await Promise.all([
        getProjectFilesRequest(projectId),
        getProjectDependenciesRequest(projectId),
      ]);

      const files = filesRes.data?.files || [];
      setSourceFiles(files);
      setGraphData(depsRes.data);

      // Keep query-param file if it exists in this project
      if (initialFile && files.some((f) => f.path === initialFile)) {
        setSelectedFile(initialFile);
      } else if (files.length > 0) {
        setSelectedFile((prev) => (files.some((f) => f.path === prev) ? prev : files[0].path));
      } else {
        setSelectedFile('');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load project source files.');
    } finally {
      setLoadingProjectData(false);
    }
  }

  useEffect(() => {
    if (selectedProjectId) {
      setSearchParams(
        selectedFile
          ? { projectId: selectedProjectId, file: selectedFile }
          : { projectId: selectedProjectId },
        { replace: true }
      );
      loadProjectAssets(selectedProjectId);
    }
  }, [selectedProjectId]);

  async function handleRunImpact() {
    if (!selectedProjectId || !selectedFile) {
      setError('Please select a project and a source file.');
      return;
    }

    setRunningImpact(true);
    setError('');
    try {
      // Ensure AST analysis has been run at least once so dependencies are fresh in MongoDB
      if (graphData?.projectStatus !== 'analyzed') {
        await analyzeProjectRequest(selectedProjectId);
        const refreshedDeps = await getProjectDependenciesRequest(selectedProjectId);
        setGraphData(refreshedDeps.data);
      }

      const res = await runImpactAnalysisRequest(selectedProjectId, selectedFile);
      setReport(res.data?.report || null);
      setImpactFilter('all');
    } catch (err) {
      setError(err.response?.data?.message || 'Impact analysis failed.');
    } finally {
      setRunningImpact(false);
    }
  }

  const filteredFiles = sourceFiles.filter((f) =>
    f.path.toLowerCase().includes(fileSearch.trim().toLowerCase())
  );

  const displayedAffected = (report?.affectedFiles || []).filter((item) => {
    if (impactFilter === 'direct') return item.impactType === 'direct';
    if (impactFilter === 'indirect') return item.impactType === 'indirect';
    return true;
  });

  return (
    <div className="page-inner">
      <div className="page-header-row">
        <div className="hero hero-tight">
          <h2>Impact Analysis</h2>
          <p className="subtitle">
            Simulate modifying a source file to trace direct and indirect dependents via BFS,
            estimate heuristic risk (0–100), and save an analysis report.
          </p>
        </div>

        <select
          className="select-input"
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          aria-label="Select project for impact analysis"
        >
          <option value="" disabled>
            Select a project
          </option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.projectName} ({p.projectStatus})
            </option>
          ))}
        </select>
      </div>

      <ErrorMessage message={error} />

      {loadingProjects ? (
        <LoadingSpinner label="Loading projects..." />
      ) : projects.length === 0 ? (
        <section className="card empty-state">
          <h3>No projects uploaded yet</h3>
          <p className="muted">Upload a ZIP project first to run impact analysis.</p>
          <Link to="/projects/upload" className="btn">
            Upload Project
          </Link>
        </section>
      ) : loadingProjectData ? (
        <LoadingSpinner label="Loading source files and dependency graph..." />
      ) : (
        <>
          {/* File Selection Panel */}
          <section className="card section-gap">
            <div className="card-header">
              <h3>1. Select Changed Source File</h3>
              <input
                type="search"
                className="inline-search"
                placeholder="Search source files..."
                value={fileSearch}
                onChange={(e) => setFileSearch(e.target.value)}
              />
            </div>

            {filteredFiles.length === 0 ? (
              <div className="empty-inline">No matching JS/TS source files found.</div>
            ) : (
              <div className="file-selector-grid">
                {filteredFiles.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    className={`file-option ${selectedFile === file.path ? 'active' : ''}`}
                    onClick={() => setSelectedFile(file.path)}
                  >
                    <span className="mono-inline">{file.path}</span>
                    <span className="file-option-meta">
                      {file.dependentsCount} dep(s)
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="impact-action-bar">
              <div className="selected-preview">
                <span className="muted small-text">Selected file:</span>{' '}
                <code className="code-pill">{selectedFile || 'None'}</code>
              </div>

              <button
                type="button"
                className="btn"
                onClick={handleRunImpact}
                disabled={!selectedFile || runningImpact}
              >
                {runningImpact ? (
                  <span>Analyzing Impact...</span>
                ) : (
                  <>
                    <Play size={15} />
                    <span>Run Impact Analysis</span>
                  </>
                )}
              </button>
            </div>
          </section>

          {/* Results */}
          {report && (
            <>
              <div className="alert alert-success alert-row">
                <span>
                  <CheckCircle2 size={16} /> Analysis saved as report for{' '}
                  <strong>{report.changedFile}</strong>.
                </span>
                <Link to={`/reports/${report.id}`} className="auth-link">
                  <FileBarChart2 size={15} /> Open Full Report →
                </Link>
              </div>

              <section className="stats-grid">
                <div className="stat-card">
                  <span className="stat-label">Direct Dependents</span>
                  <strong className="stat-value text-high">{report.directDependents.length}</strong>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Indirect Dependents</span>
                  <strong className="stat-value text-med">{report.indirectDependents.length}</strong>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Total Affected Files</span>
                  <strong className="stat-value">{report.totalAffectedFiles}</strong>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Max Dependency Depth</span>
                  <strong className="stat-value">{report.maxDepth}</strong>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Circular Dependency</span>
                  <strong className="stat-value">
                    {report.hasCircularDependency ? (
                      <span className="text-high">Detected</span>
                    ) : (
                      <span className="text-ok">None</span>
                    )}
                  </strong>
                </div>
              </section>

              <section className="grid section-gap">
                <div className="card">
                  <div className="card-header">
                    <h3>Risk Assessment</h3>
                    <RiskBadge level={report.riskLevel} />
                  </div>
                  <RiskScore
                    score={report.riskScore}
                    level={report.riskLevel}
                    scoreBreakdown={report.scoreBreakdown}
                    disclaimer={report.disclaimer}
                  />
                </div>

                <div className="card">
                  <h3>Why This Risk Level?</h3>
                  <ul className="reason-list">
                    {report.riskReasons.map((reason, idx) => (
                      <li key={idx}>
                        <AlertTriangle size={15} className="reason-icon" />
                        <span>{reason}</span>
                      </li>
                    ))}
                  </ul>

                  <h4 className="subhead">Suggested Files to Review</h4>
                  <div className="chip-list">
                    {report.suggestedReviewFiles.map((file) => (
                      <span key={file} className="mono-chip">{file}</span>
                    ))}
                  </div>
                </div>
              </section>

              {/* Affected Files & Dependency Paths */}
              <section className="card section-gap">
                <div className="card-header">
                  <h3>Potentially Affected Files &amp; BFS Paths</h3>
                  <div className="filter-pills">
                    {['all', 'direct', 'indirect'].map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        className={`pill-btn ${impactFilter === tab ? 'active' : ''}`}
                        onClick={() => setImpactFilter(tab)}
                      >
                        {tab.charAt(0).toUpperCase() + tab.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                {displayedAffected.length === 0 ? (
                  <div className="empty-inline">
                    No {impactFilter === 'all' ? '' : `${impactFilter} `}affected files found.
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Affected File</th>
                          <th>Type</th>
                          <th>Depth</th>
                          <th>Dependency Path</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayedAffected.map((item) => (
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
                            <td className="mono-cell path-cell">
                              {item.path.join(' → ')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Testing Recommendations */}
              <section className="card section-gap">
                <div className="card-header">
                  <h3>Suggested Testing Areas</h3>
                  <span className="muted small-text">
                    Rule-based suggestions — not executed test cases
                  </span>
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

              {/* Highlighted Impact Graph */}
              <section className="card">
                <div className="card-header">
                  <h3>Highlighted Impact Graph</h3>
                </div>
                <DependencyGraph
                  nodes={graphData?.nodes || []}
                  dependencies={graphData?.dependencies || []}
                  selectedFile={report.changedFile}
                  directDependents={report.directDependents}
                  indirectDependents={report.indirectDependents}
                  height={440}
                />
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}

export default ImpactAnalysisPage;
