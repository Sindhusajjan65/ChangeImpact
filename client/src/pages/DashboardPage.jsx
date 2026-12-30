import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FileCode2,
  FolderGit2,
  GitFork,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import DashboardCard from '../components/DashboardCard';
import RiskBadge from '../components/RiskBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import {
  checkServerHealth,
  getProjectsRequest,
  getReportsRequest,
} from '../services/api';

const RISK_COLORS = {
  Low: '#10b981',
  Medium: '#f59e0b',
  High: '#ef4444',
};

/**
 * Main Dashboard page displaying real metrics computed from MongoDB via
 * GET /api/projects, GET /api/reports, and GET /api/health.
 */
function DashboardPage() {
  const { user } = useAuth();

  const [projects, setProjects] = useState([]);
  const [reports, setReports] = useState([]);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);
      setError('');

      try {
        const [projRes, repRes, healthRes] = await Promise.all([
          getProjectsRequest(),
          getReportsRequest({ sort: 'newest' }),
          checkServerHealth().catch(() => null),
        ]);

        if (!active) return;

        setProjects(projRes.data?.projects || []);
        setReports(repRes.data?.reports || []);
        setHealth(healthRes?.data || null);
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message || 'Failed to load dashboard statistics.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  // Derive real metrics from API responses (never hardcoded)
  const totalProjects = projects.length;
  const totalSourceFiles = projects.reduce((sum, p) => sum + (p.supportedFileCount || 0), 0);
  const totalDependencies = projects.reduce(
    (sum, p) => sum + (p.analysisSummary?.totalDependencies || 0),
    0
  );
  const totalAnalyses = reports.length;

  const lowRiskCount = reports.filter((r) => r.riskLevel === 'Low').length;
  const mediumRiskCount = reports.filter((r) => r.riskLevel === 'Medium').length;
  const highRiskCount = reports.filter((r) => r.riskLevel === 'High').length;

  const riskChartData = [
    { name: 'Low', value: lowRiskCount },
    { name: 'Medium', value: mediumRiskCount },
    { name: 'High', value: highRiskCount },
  ].filter((d) => d.value > 0);

  const projectChartData = projects.slice(0, 6).map((p) => ({
    name: p.projectName.length > 14 ? `${p.projectName.slice(0, 14)}…` : p.projectName,
    sourceFiles: p.supportedFileCount || 0,
    dependencies: p.analysisSummary?.totalDependencies || 0,
  }));

  const recentProjects = projects.slice(0, 5);
  const recentReports = reports.slice(0, 5);

  if (loading) {
    return <LoadingSpinner label="Loading dashboard metrics..." />;
  }

  return (
    <div className="page-inner">
      <div className="page-header-row">
        <div className="hero hero-tight">
          <h2>Welcome back, {user?.name || 'Developer'}</h2>
          <p className="subtitle">
            Real-time overview of your uploaded repositories, dependency graphs, and impact analyses.
          </p>
        </div>

        <div className="header-actions">
          <Link to="/projects/upload" className="btn">
            <Upload size={16} />
            <span>Upload Project</span>
          </Link>
          <Link to="/impact" className="btn btn-secondary">
            <Activity size={16} />
            <span>Run Impact Analysis</span>
          </Link>
        </div>
      </div>

      <ErrorMessage message={error} />

      {/* Top KPI Cards */}
      <section className="kpi-grid">
        <DashboardCard
          title="Total Projects"
          value={totalProjects}
          subtitle="Uploaded ZIP archives"
          icon={FolderGit2}
          accent="indigo"
        />
        <DashboardCard
          title="Source Files"
          value={totalSourceFiles}
          subtitle="Supported JS / TS files"
          icon={FileCode2}
          accent="blue"
        />
        <DashboardCard
          title="Dependencies"
          value={totalDependencies}
          subtitle="Directed edges detected"
          icon={GitFork}
          accent="purple"
        />
        <DashboardCard
          title="Analyses Performed"
          value={totalAnalyses}
          subtitle="Saved impact reports"
          icon={Activity}
          accent="cyan"
        />
      </section>

      {/* Risk Count Row */}
      <section className="risk-summary-row">
        <div className="risk-summary-card risk-card-low">
          <CheckCircle2 size={20} />
          <div>
            <div className="risk-summary-val">{lowRiskCount}</div>
            <div className="risk-summary-label">Low-Risk Analyses (0–30)</div>
          </div>
        </div>
        <div className="risk-summary-card risk-card-medium">
          <AlertTriangle size={20} />
          <div>
            <div className="risk-summary-val">{mediumRiskCount}</div>
            <div className="risk-summary-label">Medium-Risk Analyses (31–65)</div>
          </div>
        </div>
        <div className="risk-summary-card risk-card-high">
          <ShieldAlert size={20} />
          <div>
            <div className="risk-summary-val">{highRiskCount}</div>
            <div className="risk-summary-label">High-Risk Analyses (66–100)</div>
          </div>
        </div>
      </section>

      {/* Charts */}
      <section className="charts-grid">
        <div className="card">
          <div className="card-header">
            <h3>Project Statistics</h3>
            <span className="muted small-text">JS/TS files vs dependencies</span>
          </div>
          {projectChartData.length === 0 ? (
            <div className="empty-chart">
              Upload a project to see file and dependency statistics.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={projectChartData} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                <XAxis dataKey="name" stroke="#9ca3af" fontSize={12} />
                <YAxis stroke="#9ca3af" fontSize={12} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    background: '#111827',
                    border: '1px solid #374151',
                    borderRadius: 8,
                    color: '#f3f4f6',
                  }}
                />
                <Legend />
                <Bar dataKey="sourceFiles" name="Source Files" fill="#6366f1" radius={[5, 5, 0, 0]} />
                <Bar dataKey="dependencies" name="Dependencies" fill="#38bdf8" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3>Risk Distribution</h3>
            <span className="muted small-text">Heuristic estimate breakdown</span>
          </div>
          {riskChartData.length === 0 ? (
            <div className="empty-chart">
              Run an impact analysis to view risk distribution.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie
                  data={riskChartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={88}
                  paddingAngle={4}
                >
                  {riskChartData.map((entry) => (
                    <Cell key={entry.name} fill={RISK_COLORS[entry.name]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: '#111827',
                    border: '1px solid #374151',
                    borderRadius: 8,
                    color: '#f3f4f6',
                  }}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Recent Projects & Recent Reports */}
      <section className="grid">
        <div className="card">
          <div className="card-header">
            <h3>Recent Projects</h3>
            <Link to="/projects" className="auth-link small-text">View all →</Link>
          </div>
          {recentProjects.length === 0 ? (
            <div className="empty-inline">
              No projects uploaded yet. <Link to="/projects/upload" className="auth-link">Upload one</Link>.
            </div>
          ) : (
            <div className="recent-list">
              {recentProjects.map((project) => (
                <Link
                  key={project.id}
                  to={`/projects/${project.id}`}
                  className="recent-item"
                >
                  <div>
                    <div className="recent-title">{project.projectName}</div>
                    <div className="recent-sub">
                      {project.supportedFileCount} JS/TS files · {project.analysisSummary?.totalDependencies || 0} deps
                    </div>
                  </div>
                  <span className="badge badge-info">{project.projectStatus}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3>Recent Analysis Activity</h3>
            <Link to="/reports" className="auth-link small-text">View all →</Link>
          </div>
          {recentReports.length === 0 ? (
            <div className="empty-inline">
              No impact reports saved yet. Analyze a project to generate your first report.
            </div>
          ) : (
            <div className="recent-list">
              {recentReports.map((report) => (
                <Link
                  key={report.id}
                  to={`/reports/${report.id}`}
                  className="recent-item"
                >
                  <div className="recent-left">
                    <div className="recent-title mono-inline">{report.changedFile}</div>
                    <div className="recent-sub">
                      {report.projectName || 'Project'} · {report.totalAffectedFiles} affected · Score {report.riskScore}
                    </div>
                  </div>
                  <RiskBadge level={report.riskLevel} />
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Compact System Status */}
      <section className="system-strip">
        <span>
          Backend API:{' '}
          <strong className={health ? 'text-ok' : 'text-err'}>
            {health ? 'Online' : 'Offline'}
          </strong>
        </span>
        <span>
          MongoDB:{' '}
          <strong className={health?.database === 'connected' ? 'text-ok' : 'text-err'}>
            {health?.database || 'unavailable'}
          </strong>
        </span>
        <span className="muted">
          Scores are static-analysis heuristics, not bug probabilities.
        </span>
      </section>
    </div>
  );
}

export default DashboardPage;
