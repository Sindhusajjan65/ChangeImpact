import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import RiskBadge from '../components/RiskBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorMessage from '../components/ErrorMessage';
import { getReportByIdRequest } from '../services/api';

function formatDelta(val) {
  if (val > 0) return `+${val}`;
  return `${val}`;
}

function CompareReportsPage() {
  const [searchParams] = useSearchParams();
  const idA = searchParams.get('a');
  const idB = searchParams.get('b');

  const [reportA, setReportA] = useState(null);
  const [reportB, setReportB] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadPair() {
      if (!idA || !idB) {
        setError('Please select two analysis reports from the Reports page to compare.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');
      try {
        const [resA, resB] = await Promise.all([
          getReportByIdRequest(idA),
          getReportByIdRequest(idB),
        ]);
        if (active) {
          setReportA(resA.data?.report || null);
          setReportB(resB.data?.report || null);
        }
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message || 'Could not load one or both reports.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadPair();
    return () => {
      active = false;
    };
  }, [idA, idB]);

  if (loading) {
    return <LoadingSpinner label="Comparing selected reports..." />;
  }

  if (error || !reportA || !reportB) {
    return (
      <div className="page-inner">
        <div className="breadcrumb">
          <Link to="/reports" className="auth-link">← Back to Analysis Reports</Link>
        </div>
        <section className="card">
          <ErrorMessage message={error || 'Two valid reports are required for comparison.'} />
          <Link to="/reports" className="btn btn-secondary">
            Go to Reports
          </Link>
        </section>
      </div>
    );
  }

  const filesA = new Set(reportA.affectedFiles.map((f) => f.file));
  const filesB = new Set(reportB.affectedFiles.map((f) => f.file));

  const sharedFiles = Array.from(filesA).filter((f) => filesB.has(f)).sort();
  const onlyInA = Array.from(filesA).filter((f) => !filesB.has(f)).sort();
  const onlyInB = Array.from(filesB).filter((f) => !filesA.has(f)).sort();

  const scoreDiff = reportB.riskScore - reportA.riskScore;
  const affectedDiff = reportB.totalAffectedFiles - reportA.totalAffectedFiles;
  const depthDiff = reportB.maxDepth - reportA.maxDepth;

  const chartData = [
    { metric: 'Risk Score', A: reportA.riskScore, B: reportB.riskScore },
    { metric: 'Direct Deps', A: reportA.directDependents.length, B: reportB.directDependents.length },
    { metric: 'Indirect Deps', A: reportA.indirectDependents.length, B: reportB.indirectDependents.length },
    { metric: 'Total Affected', A: reportA.totalAffectedFiles, B: reportB.totalAffectedFiles },
    { metric: 'Max Depth', A: reportA.maxDepth, B: reportB.maxDepth },
  ];

  return (
    <div className="page-inner">
      <div className="breadcrumb">
        <Link to="/reports" className="auth-link">← Back to Analysis Reports</Link>
      </div>

      <section className="hero">
        <h2>Compare Analysis Reports</h2>
        <p className="subtitle">
          Side-by-side comparison of risk scores, affected files, and dependency depth (Report B minus Report A).
        </p>
      </section>

      <section className="grid section-gap">
        <div className="card">
          <div className="card-header">
            <span className="badge badge-info">Report A</span>
            <RiskBadge level={reportA.riskLevel} />
          </div>
          <div className="mono-box">{reportA.changedFile}</div>
          <p className="muted small-text mt-sm">
            {reportA.projectName || 'Project'} · {new Date(reportA.createdAt).toLocaleString()}
          </p>
          <div className="compare-nums">
            <span>Score: <strong>{reportA.riskScore}</strong></span>
            <span>Affected: <strong>{reportA.totalAffectedFiles}</strong></span>
            <span>Depth: <strong>{reportA.maxDepth}</strong></span>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <span className="badge badge-info">Report B</span>
            <RiskBadge level={reportB.riskLevel} />
          </div>
          <div className="mono-box">{reportB.changedFile}</div>
          <p className="muted small-text mt-sm">
            {reportB.projectName || 'Project'} · {new Date(reportB.createdAt).toLocaleString()}
          </p>
          <div className="compare-nums">
            <span>Score: <strong>{reportB.riskScore}</strong></span>
            <span>Affected: <strong>{reportB.totalAffectedFiles}</strong></span>
            <span>Depth: <strong>{reportB.maxDepth}</strong></span>
          </div>
        </div>
      </section>

      <section className="stats-grid section-gap">
        <div className="stat-card">
          <span className="stat-label">Risk Score Change (B − A)</span>
          <strong className={`stat-value ${scoreDiff > 0 ? 'text-high' : scoreDiff < 0 ? 'text-ok' : ''}`}>
            {formatDelta(scoreDiff)}
          </strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Affected Files Change</span>
          <strong className={`stat-value ${affectedDiff > 0 ? 'text-high' : affectedDiff < 0 ? 'text-ok' : ''}`}>
            {formatDelta(affectedDiff)}
          </strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Max Depth Change</span>
          <strong className="stat-value">{formatDelta(depthDiff)}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Shared Affected Files</span>
          <strong className="stat-value">{sharedFiles.length}</strong>
        </div>
      </section>

      <section className="card section-gap">
        <h3>Metric Comparison</h3>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
            <XAxis dataKey="metric" stroke="#9ca3af" fontSize={12} />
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
            <Bar dataKey="A" name="Report A" fill="#6366f1" radius={[5, 5, 0, 0]} />
            <Bar dataKey="B" name="Report B" fill="#38bdf8" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </section>

      <section className="grid-3">
        <div className="card">
          <h4>Only in Report A ({onlyInA.length})</h4>
          {onlyInA.length === 0 ? (
            <p className="muted small-text mt-sm">None</p>
          ) : (
            <ul className="compact-list mt-sm">
              {onlyInA.map((f) => <li key={f} className="mono-inline">{f}</li>)}
            </ul>
          )}
        </div>

        <div className="card">
          <h4>Shared Affected ({sharedFiles.length})</h4>
          {sharedFiles.length === 0 ? (
            <p className="muted small-text mt-sm">None</p>
          ) : (
            <ul className="compact-list mt-sm">
              {sharedFiles.map((f) => <li key={f} className="mono-inline">{f}</li>)}
            </ul>
          )}
        </div>

        <div className="card">
          <h4>Only in Report B ({onlyInB.length})</h4>
          {onlyInB.length === 0 ? (
            <p className="muted small-text mt-sm">None</p>
          ) : (
            <ul className="compact-list mt-sm">
              {onlyInB.map((f) => <li key={f} className="mono-inline">{f}</li>)}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

export default CompareReportsPage;
