import { useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

function SettingsPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="page-inner">
      <section className="hero">
        <h2>Settings</h2>
        <p className="subtitle">
          View your account profile and session details. Sensitive credentials such as password hashes
          and JWT secrets are never exposed to the client.
        </p>
      </section>

      <section className="grid">
        <div className="card">
          <div className="card-header">
            <h3>Profile Information</h3>
            <User size={18} className="muted" />
          </div>

          <div className="meta meta-flush">
            <div><strong>Name:</strong> {user?.name || 'N/A'}</div>
            <div><strong>Email:</strong> {user?.email || 'N/A'}</div>
            <div>
              <strong>Account Created:</strong>{' '}
              {user?.createdAt ? new Date(user.createdAt).toLocaleString() : 'N/A'}
            </div>
            <div>
              <strong>Last Updated:</strong>{' '}
              {user?.updatedAt ? new Date(user.updatedAt).toLocaleString() : 'N/A'}
            </div>
            <div><strong>Account ID:</strong> <code className="mono-inline">{user?.id || 'N/A'}</code></div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3>Session &amp; Security</h3>
            <ShieldCheck size={18} className="text-ok" />
          </div>

          <p className="muted small-text">
            Your session is authenticated using a signed JSON Web Token (JWT) stored in your browser.
            All API endpoints verify ownership so only you can access your uploaded projects and analysis reports.
          </p>

          <div className="settings-actions">
            <button type="button" className="btn btn-danger-outline" onClick={handleLogout}>
              <LogOut size={16} />
              <span>Log Out of ChangeImpact</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export default SettingsPage;
