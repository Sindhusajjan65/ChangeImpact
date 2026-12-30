/**
 * Reusable KPI summary card used on the Dashboard and analysis overview rows.
 */
function DashboardCard({ title, value, subtitle, icon: Icon, accent = 'indigo' }) {
  return (
    <div className="kpi-card">
      <div className="kpi-top">
        <span className="kpi-title">{title}</span>
        {Icon && (
          <span className={`kpi-icon kpi-accent-${accent}`} aria-hidden="true">
            <Icon size={18} />
          </span>
        )}
      </div>
      <div className="kpi-value">{value}</div>
      {subtitle && <div className="kpi-subtitle">{subtitle}</div>}
    </div>
  );
}

export default DashboardCard;
