import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderGit2,
  Upload,
  Network,
  Activity,
  FileBarChart2,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/projects', label: 'My Projects', icon: FolderGit2, end: true },
  { to: '/projects/upload', label: 'Upload Project', icon: Upload, end: false },
  { to: '/graph', label: 'Dependency Graph', icon: Network, end: false },
  { to: '/impact', label: 'Impact Analysis', icon: Activity, end: false },
  { to: '/reports', label: 'Analysis Reports', icon: FileBarChart2, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
];

/**
 * Shared responsive application shell wrapping all protected pages.
 * Renders a fixed dark-navy left sidebar (collapsible drawer on mobile),
 * top bar, user profile footer, and the current page inside <Outlet />.
 */
function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  function closeSidebar() {
    setSidebarOpen(false);
  }

  const initials = (user?.name || 'U')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-row brand-row-tight">
            <span className="logo-mark" aria-hidden="true">CI</span>
            <div>
              <div className="sidebar-title">ChangeImpact</div>
              <div className="sidebar-subtitle">Impact Analysis</div>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn sidebar-close"
            onClick={closeSidebar}
            aria-label="Close navigation menu"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Primary">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={closeSidebar}
              className={({ isActive }) =>
                `sidebar-link ${isActive ? 'active' : ''}`
              }
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="user-avatar" aria-hidden="true">{initials}</div>
            <div className="user-meta">
              <div className="user-name">{user?.name || 'Developer'}</div>
              <div className="user-email">{user?.email || ''}</div>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-logout"
            onClick={handleLogout}
          >
            <LogOut size={16} />
            <span>Log Out</span>
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <button
            type="button"
            className="icon-btn mobile-menu-btn"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu size={22} />
          </button>

          <div className="topbar-note">
            Static-analysis estimates · Not guaranteed runtime bug predictions
          </div>

          <div className="topbar-right">
            <span className="topbar-user-pill">{user?.name || 'Developer'}</span>
          </div>
        </header>

        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default AppLayout;
