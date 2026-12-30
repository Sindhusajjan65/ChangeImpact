/**
 * Displays a consistent Low (Green), Medium (Orange), or High (Red) risk badge.
 */
function RiskBadge({ level = 'Low' }) {
  const normalized = (level || 'Low').toLowerCase();
  let cls = 'badge risk-low';
  if (normalized === 'medium') cls = 'badge risk-medium';
  if (normalized === 'high') cls = 'badge risk-high';

  return <span className={cls}>{level} Risk</span>;
}

export default RiskBadge;
