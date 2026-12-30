import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import RiskBadge from './RiskBadge';

function getScoreColor(level) {
  const normalized = (level || '').toLowerCase();
  if (normalized === 'high') return '#ef4444';
  if (normalized === 'medium') return '#f59e0b';
  return '#10b981';
}

/**
 * Displays the heuristic 0-100 risk score, risk badge, Recharts factor breakdown,
 * and static-analysis disclaimer.
 */
function RiskScore({ score = 0, level = 'Low', scoreBreakdown = null, disclaimer = '' }) {
  const color = getScoreColor(level);

  const chartData = scoreBreakdown
    ? [
        { factor: 'Direct', score: scoreBreakdown.directScore || 0, max: 30 },
        { factor: 'Indirect', score: scoreBreakdown.indirectScore || 0, max: 20 },
        { factor: 'Ratio', score: scoreBreakdown.affectedRatioScore || 0, max: 20 },
        { factor: 'Depth', score: scoreBreakdown.depthScore || 0, max: 15 },
        { factor: 'Centrality', score: scoreBreakdown.centralityScore || 0, max: 15 },
      ]
    : [];

  return (
    <div className="risk-score-panel">
      <div className="risk-score-header">
        <div
          className="risk-gauge"
          style={{ borderColor: color }}
          aria-label={`Risk score ${score} out of 100`}
        >
          <span className="risk-gauge-value" style={{ color }}>
            {score}
          </span>
          <span className="risk-gauge-max">/ 100</span>
        </div>

        <div className="risk-score-meta">
          <RiskBadge level={level} />
          <p className="muted risk-disclaimer">
            {disclaimer ||
              'Heuristic static-analysis score summarizing dependency reach. It is NOT a probability of bugs.'}
          </p>
        </div>
      </div>

      {chartData.length > 0 && (
        <div className="risk-chart-wrap">
          <div className="mini-chart-title">Score Breakdown (Weighted Points)</div>
          <ResponsiveContainer width="100%" height={190}>
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="factor" stroke="#9ca3af" fontSize={12} />
              <YAxis stroke="#9ca3af" fontSize={12} domain={[0, 30]} />
              <Tooltip
                contentStyle={{
                  background: '#111827',
                  border: '1px solid #374151',
                  borderRadius: 8,
                  color: '#f3f4f6',
                }}
                formatter={(value, _name, props) => [`${value} / ${props.payload.max} pts`, 'Score']}
              />
              <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                {chartData.map((entry) => (
                  <Cell key={entry.factor} fill={color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export default RiskScore;
