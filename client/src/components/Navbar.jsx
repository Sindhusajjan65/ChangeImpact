import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * Top navigation bar shared by all protected pages.
 */
function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <header className="topbar">
      <div className="brand-row brand-row-tight">
        <span className="logo-mark" aria-hidden="true">CI</span>
        <div>
          <h1 className="topbar-title">ChangeImpact</h1>
          <span className="topbar-subtitle">Static Change Impact Platform</span>
        </div>
      </div>

      <nav className="nav-links" aria-label="Main navigation">
        <NavLink
          to="/dashboard"
          className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
        >
          Dashboard
        </NavLink>
        <NavLink
          to="/projects"
          end
          className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
        >
          My Projects
        </NavLink>
        <NavLink
          to="/projects/upload"
          className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
        >
          Upload Project
        </NavLink>
      </nav>

      <div className="topbar-actions">
        {user?.name && <span className="nav-user">{user.name}</span>}
        <button type="button" className="btn btn-secondary" onClick={handleLogout}>
          Log Out
        </button>
      </div>
    </header>
  );
}

export default Navbar;
