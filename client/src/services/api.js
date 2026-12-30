import axios from 'axios';

// Key used to persist the JWT token in the browser's localStorage
export const TOKEN_STORAGE_KEY = 'changeimpact_token';

// Vite exposes environment variables prefixed with VITE_ to the browser.
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

/**
 * Request interceptor: runs automatically before EVERY Axios request.
 * If the user has a saved JWT token, attach it as:
 *   Authorization: Bearer <token>
 */
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

/**
 * Stage 1: Check Express API and MongoDB connection status.
 */
export async function checkServerHealth() {
  const response = await api.get('/health');
  return response.data;
}

/**
 * Stage 2: Register a new user account.
 */
export async function registerRequest({ name, email, password }) {
  const response = await api.post('/auth/register', { name, email, password });
  return response.data;
}

/**
 * Stage 2: Log in with email and password.
 */
export async function loginRequest({ email, password }) {
  const response = await api.post('/auth/login', { email, password });
  return response.data;
}

/**
 * Stage 2: Fetch the currently authenticated user's profile (protected route).
 */
export async function getCurrentUserRequest() {
  const response = await api.get('/auth/me');
  return response.data;
}

/**
 * Stage 3: Upload a project ZIP archive with upload progress tracking.
 * FormData sets its own multipart boundary header, so we unset JSON Content-Type.
 */
export async function uploadProjectRequest(formData, onUploadProgress) {
  const response = await api.post('/projects/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    timeout: 60000,
    onUploadProgress,
  });
  return response.data;
}

/**
 * Stage 3: List all projects owned by the authenticated user.
 */
export async function getProjectsRequest(search = '') {
  const params = search.trim() ? { search: search.trim() } : {};
  const response = await api.get('/projects', { params });
  return response.data;
}

/**
 * Stage 3: Fetch a single project's metadata and extracted file tree.
 */
export async function getProjectByIdRequest(projectId) {
  const response = await api.get(`/projects/${projectId}`);
  return response.data;
}

/**
 * Stage 3: Delete a project and its extracted source files.
 */
export async function deleteProjectRequest(projectId) {
  const response = await api.delete(`/projects/${projectId}`);
  return response.data;
}

/**
 * Stage 4: Run AST static analysis on an uploaded project.
 */
export async function analyzeProjectRequest(projectId) {
  const response = await api.post(`/analysis/${projectId}/analyze`, {}, { timeout: 60000 });
  return response.data;
}

/**
 * Stage 4: Fetch stored dependency edges and graph adjacency lists from MongoDB.
 */
export async function getProjectDependenciesRequest(projectId) {
  const response = await api.get(`/analysis/${projectId}/dependencies`);
  return response.data;
}

/**
 * Stage 4: Fetch supported JS/TS source files with dependency counts.
 */
export async function getProjectFilesRequest(projectId, search = '') {
  const params = search.trim() ? { search: search.trim() } : {};
  const response = await api.get(`/analysis/${projectId}/files`, { params });
  return response.data;
}

/**
 * Stage 5: Run BFS change impact analysis and persist a new report.
 */
export async function runImpactAnalysisRequest(projectId, changedFile) {
  const response = await api.post(`/analysis/${projectId}/impact`, { changedFile });
  return response.data;
}

/**
 * Stage 5: List saved analysis reports (supports riskLevel, projectId, sort filters).
 */
export async function getReportsRequest(filters = {}) {
  const params = {};
  if (filters.riskLevel && filters.riskLevel !== 'All') params.riskLevel = filters.riskLevel;
  if (filters.projectId) params.projectId = filters.projectId;
  if (filters.sort) params.sort = filters.sort;
  const response = await api.get('/reports', { params });
  return response.data;
}

/**
 * Stage 5: Fetch a single analysis report by ID.
 */
export async function getReportByIdRequest(reportId) {
  const response = await api.get(`/reports/${reportId}`);
  return response.data;
}

/**
 * Stage 5: Delete a saved analysis report by ID.
 */
export async function deleteReportRequest(reportId) {
  const response = await api.delete(`/reports/${reportId}`);
  return response.data;
}

export default api;
