import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import AppLayout from './layouts/AppLayout';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import MyProjectsPage from './pages/MyProjectsPage';
import UploadProjectPage from './pages/UploadProjectPage';
import ProjectDetailsPage from './pages/ProjectDetailsPage';
import DependencyGraphPage from './pages/DependencyGraphPage';
import ImpactAnalysisPage from './pages/ImpactAnalysisPage';
import AnalysisReportsPage from './pages/AnalysisReportsPage';
import ReportDetailsPage from './pages/ReportDetailsPage';
import CompareReportsPage from './pages/CompareReportsPage';
import SettingsPage from './pages/SettingsPage';

function App() {
  return (
    <Routes>
      {/* Public authentication routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Private routes protected by JWT and wrapped in shared Sidebar layout */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/projects" element={<MyProjectsPage />} />
          <Route path="/projects/upload" element={<UploadProjectPage />} />
          <Route path="/projects/:id" element={<ProjectDetailsPage />} />
          <Route path="/graph" element={<DependencyGraphPage />} />
          <Route path="/impact" element={<ImpactAnalysisPage />} />
          <Route path="/reports" element={<AnalysisReportsPage />} />
          <Route path="/reports/compare" element={<CompareReportsPage />} />
          <Route path="/reports/:id" element={<ReportDetailsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>

      {/* Default & fallback redirects */}
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export default App;
