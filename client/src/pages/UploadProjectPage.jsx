import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ErrorMessage from '../components/ErrorMessage';
import { uploadProjectRequest } from '../services/api';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function UploadProjectPage() {
  const navigate = useNavigate();

  const [projectName, setProjectName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  function handleFileChange(event) {
    setError('');
    const file = event.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!file.name.toLowerCase().endsWith('.zip')) {
      setSelectedFile(null);
      setError('Only .zip files are allowed. Please compress your project folder as a ZIP archive.');
      event.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setSelectedFile(null);
      setError('ZIP file is too large. Maximum allowed upload size is 10 MB.');
      event.target.value = '';
      return;
    }

    setSelectedFile(file);

    if (!projectName.trim()) {
      const baseName = file.name.replace(/\.zip$/i, '').replace(/[-_]+/g, ' ').trim();
      if (baseName.length >= 2) {
        setProjectName(baseName.slice(0, 100));
      }
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const trimmedName = projectName.trim();
    if (trimmedName.length < 2) {
      setError('Project name must be at least 2 characters.');
      return;
    }

    if (description.trim().length > 500) {
      setError('Description must not exceed 500 characters.');
      return;
    }

    if (!selectedFile) {
      setError('Please select a .zip archive containing your project source code.');
      return;
    }

    const formData = new FormData();
    formData.append('projectName', trimmedName);
    formData.append('description', description.trim());
    formData.append('projectZip', selectedFile);

    setUploading(true);
    setProgress(0);

    try {
      const result = await uploadProjectRequest(formData, (progressEvent) => {
        if (progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setProgress(percent);
        }
      });

      const createdId = result.data?.project?.id;
      if (createdId) {
        navigate(`/projects/${createdId}`, { replace: true });
      } else {
        navigate('/projects', { replace: true });
      }
    } catch (err) {
      setProgress(0);
      setError(
        err.response?.data?.message ||
          'Upload failed. Please verify the ZIP archive and try again.'
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="page-inner">
      <section className="hero">
        <h2>Upload Project</h2>
        <p className="subtitle">
          Upload a JavaScript or TypeScript project as a <code>.zip</code> archive (max 10 MB).
          Folders like <code>node_modules</code>, <code>.git</code>, <code>dist</code>, and{' '}
          <code>build</code> are automatically excluded during secure extraction.
        </p>
      </section>

      <section className="card card-narrow">
        <ErrorMessage message={error} />

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          <div className="form-group">
            <label htmlFor="project-name">Project name</label>
            <input
              id="project-name"
              type="text"
              placeholder="e.g., Auth Service API"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              disabled={uploading}
              maxLength={100}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="project-description">Description (optional)</label>
            <textarea
              id="project-description"
              rows={3}
              placeholder="Briefly describe what this repository does..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={uploading}
              maxLength={500}
            />
            <span className="field-hint">{description.length}/500 characters</span>
          </div>

          <div className="form-group">
            <label htmlFor="project-zip">Project ZIP file</label>
            <label
              htmlFor="project-zip"
              className={`file-drop ${selectedFile ? 'file-drop-selected' : ''}`}
            >
              <input
                id="project-zip"
                type="file"
                accept=".zip,application/zip,application/x-zip-compressed"
                onChange={handleFileChange}
                disabled={uploading}
                className="file-input-hidden"
              />
              {selectedFile ? (
                <>
                  <strong>{selectedFile.name}</strong>
                  <span className="muted">{formatSize(selectedFile.size)} · Click to change</span>
                </>
              ) : (
                <>
                  <strong>Choose a .zip archive</strong>
                  <span className="muted">Maximum file size: 10 MB</span>
                </>
              )}
            </label>
          </div>

          {uploading && (
            <div className="progress-wrapper" aria-live="polite">
              <div className="progress-label">
                <span>{progress < 100 ? 'Uploading archive...' : 'Extracting & scanning files...'}</span>
                <span>{progress}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          <div className="form-actions">
            <Link to="/projects" className="btn btn-secondary">
              Cancel
            </Link>
            <button type="submit" className="btn" disabled={uploading}>
              {uploading ? 'Uploading...' : 'Upload & Extract Project'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default UploadProjectPage;
