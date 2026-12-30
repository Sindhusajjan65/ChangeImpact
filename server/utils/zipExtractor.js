const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');

// Base folder where uploaded temp ZIPs and extracted projects live
const UPLOADS_ROOT = path.resolve(__dirname, '..', 'uploads');
const TMP_UPLOAD_DIR = path.join(UPLOADS_ROOT, 'tmp');
const PROJECTS_STORAGE_DIR = path.join(UPLOADS_ROOT, 'projects');

// Folders ignored during extraction (keeps storage clean & fast)
const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  '.next',
  '.cache',
  '__pycache__',
  '__MACOSX',
  '.vscode',
  '.idea',
]);

// OS clutter files ignored during extraction
const EXCLUDED_FILES = new Set(['.DS_Store', 'Thumbs.db']);

// Source extensions that Stage 4's JS/TS analysis engine will parse
const SUPPORTED_EXTENSIONS = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs']);

// Safety limits to protect against zip bombs / oversized extractions
const MAX_EXTRACTED_FILES = 1000;
const MAX_EXTRACTED_BYTES = 50 * 1024 * 1024; // 50 MB uncompressed

/**
 * Ensures required upload directories exist on disk.
 */
function ensureUploadDirs() {
  fs.mkdirSync(TMP_UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(PROJECTS_STORAGE_DIR, { recursive: true });
}

/**
 * Normalizes a ZIP entry path and rejects path traversal attempts (Zip Slip).
 * Returns a clean forward-slash relative path, or throws an error with statusCode 400.
 */
function sanitizeZipEntryPath(rawEntryName) {
  if (typeof rawEntryName !== 'string' || rawEntryName.includes('\0')) {
    const err = new Error('Unsafe file path detected in ZIP archive.');
    err.statusCode = 400;
    throw err;
  }

  // Convert Windows backslashes to forward slashes for consistent checks
  const normalized = rawEntryName.replace(/\\/g, '/').trim();

  // Reject absolute Unix paths (/etc/passwd) and Windows drive paths (C:/...)
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) {
    const err = new Error('Unsafe absolute path detected in ZIP archive.');
    err.statusCode = 400;
    throw err;
  }

  const segments = normalized.split('/').filter((seg) => seg.length > 0 && seg !== '.');

  // Reject ANY ".." segment (prevents escaping the extraction directory)
  if (segments.some((seg) => seg === '..')) {
    const err = new Error('Path traversal attempt detected in ZIP archive.');
    err.statusCode = 400;
    throw err;
  }

  return segments.join('/');
}

/**
 * Returns true if any segment belongs to EXCLUDED_DIRS or filename is OS clutter.
 */
function isExcludedPath(relativePath) {
  const segments = relativePath.split('/');
  const fileName = segments[segments.length - 1];

  if (EXCLUDED_FILES.has(fileName)) {
    return true;
  }

  return segments.some((segment) => EXCLUDED_DIRS.has(segment));
}

/**
 * Detects whether a ZIP entry is a Unix symbolic link (unsafe to extract).
 */
function isSymlinkEntry(entry) {
  const unixMode = (entry.attr >>> 16) & 0o170000;
  return unixMode === 0o120000;
}

/**
 * If every file inside the ZIP sits inside a single top-level folder
 * (common when zipping a folder like `my-app/src/index.js`), return that
 * folder prefix so we can strip it cleanly.
 */
function detectCommonRootPrefix(filePaths) {
  if (filePaths.length === 0) return '';

  const firstParts = filePaths.map((p) => {
    const idx = p.indexOf('/');
    return idx === -1 ? '' : p.slice(0, idx);
  });

  const candidate = firstParts[0];
  if (!candidate) return '';

  const allSharePrefix = firstParts.every((part) => part === candidate);
  return allSharePrefix ? `${candidate}/` : '';
}

/**
 * Safely deletes a directory ONLY if it strictly resides inside PROJECTS_STORAGE_DIR.
 */
function safeRemoveProjectDir(targetDir) {
  if (!targetDir) return;

  const resolvedBase = path.resolve(PROJECTS_STORAGE_DIR);
  const resolvedTarget = path.resolve(targetDir);

  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Refused to delete directory outside project storage.');
  }

  fs.rmSync(resolvedTarget, { recursive: true, force: true });
}

/**
 * Safely deletes a temporary uploaded ZIP file if it exists.
 */
function safeRemoveFile(filePath) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Best-effort cleanup for temp upload files
  }
}

/**
 * Securely validates and extracts a ZIP archive into `destinationDir`.
 * Always removes `destinationDir` on error so partial/unsafe files are never kept.
 */
function extractZipSecurely(zipFilePath, destinationDir) {
  ensureUploadDirs();

  const resolvedDest = path.resolve(destinationDir);
  if (!resolvedDest.startsWith(path.resolve(PROJECTS_STORAGE_DIR) + path.sep)) {
    const err = new Error('Invalid project extraction path.');
    err.statusCode = 400;
    throw err;
  }

  let zip;
  try {
    zip = new AdmZip(zipFilePath);
  } catch {
    const err = new Error('Invalid or corrupted ZIP file. Please upload a valid .zip archive.');
    err.statusCode = 400;
    throw err;
  }

  let entries;
  try {
    entries = zip.getEntries();
  } catch {
    const err = new Error('Could not read ZIP archive contents. The file may be corrupted.');
    err.statusCode = 400;
    throw err;
  }

  if (!entries || entries.length === 0) {
    const err = new Error('The uploaded ZIP file is empty.');
    err.statusCode = 400;
    throw err;
  }

  // Pass 1: Validate every entry path (fail fast on ANY path traversal attack!)
  const candidateFiles = [];
  let excludedEntriesCount = 0;

  for (const entry of entries) {
    const safeRelPath = sanitizeZipEntryPath(entry.entryName);
    if (!safeRelPath || entry.isDirectory) {
      continue;
    }

    if (isSymlinkEntry(entry)) {
      excludedEntriesCount += 1;
      continue;
    }

    if (isExcludedPath(safeRelPath)) {
      excludedEntriesCount += 1;
      continue;
    }

    candidateFiles.push({ entry, safeRelPath });
  }

  if (candidateFiles.length === 0) {
    const err = new Error(
      'No usable project files found after excluding folders such as node_modules, .git, dist, and build.'
    );
    err.statusCode = 400;
    throw err;
  }

  if (candidateFiles.length > MAX_EXTRACTED_FILES) {
    const err = new Error(
      `Project contains too many files (${candidateFiles.length}). Maximum allowed is ${MAX_EXTRACTED_FILES} files.`
    );
    err.statusCode = 400;
    throw err;
  }

  const rootPrefix = detectCommonRootPrefix(candidateFiles.map((f) => f.safeRelPath));

  // Pass 2: Extract validated files to disk with strict size & boundary checks
  fs.mkdirSync(resolvedDest, { recursive: true });

  let fileCount = 0;
  let supportedFileCount = 0;
  let totalSizeBytes = 0;

  try {
    for (const { entry, safeRelPath } of candidateFiles) {
      const strippedPath =
        rootPrefix && safeRelPath.startsWith(rootPrefix)
          ? safeRelPath.slice(rootPrefix.length)
          : safeRelPath;

      if (!strippedPath) continue;

      // Double-check against directory escape after path joining
      const outputPath = path.resolve(resolvedDest, strippedPath);
      if (!outputPath.startsWith(resolvedDest + path.sep)) {
        const err = new Error('Unsafe file path detected during extraction.');
        err.statusCode = 400;
        throw err;
      }

      // Check declared header size before decompressing into memory
      const declaredSize = entry.header?.size || 0;
      if (totalSizeBytes + declaredSize > MAX_EXTRACTED_BYTES) {
        const err = new Error(
          'Extracted project exceeds the maximum uncompressed size limit of 50 MB.'
        );
        err.statusCode = 400;
        throw err;
      }

      const dataBuffer = entry.getData();

      // Check actual decompressed size (protects against spoofed ZIP headers)
      totalSizeBytes += dataBuffer.length;
      if (totalSizeBytes > MAX_EXTRACTED_BYTES) {
        const err = new Error(
          'Extracted project exceeds the maximum uncompressed size limit of 50 MB.'
        );
        err.statusCode = 400;
        throw err;
      }

      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, dataBuffer);

      fileCount += 1;
      const ext = path.extname(strippedPath).toLowerCase();
      if (SUPPORTED_EXTENSIONS.has(ext)) {
        supportedFileCount += 1;
      }
    }
  } catch (error) {
    safeRemoveProjectDir(resolvedDest);
    throw error;
  }

  return {
    fileCount,
    supportedFileCount,
    totalSizeBytes,
    excludedEntriesCount,
  };
}

/**
 * Recursively reads a project directory on disk and builds:
 * - `tree`: nested folder/file tree sorted folders-first, alphabetically
 * - `files`: flat array of { path, name, extension, sizeBytes, isSupported }
 */
function buildProjectFileStructure(projectDir) {
  const resolvedBase = path.resolve(projectDir);
  if (!fs.existsSync(resolvedBase)) {
    return { tree: [], files: [] };
  }

  const files = [];

  function walk(currentDir, relativePrefix = '') {
    const dirEntries = fs.readdirSync(currentDir, { withFileTypes: true });

    // Sort folders before files, then alphabetically
    dirEntries.sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

    const nodes = [];

    for (const dirent of dirEntries) {
      if (EXCLUDED_FILES.has(dirent.name) || EXCLUDED_DIRS.has(dirent.name)) {
        continue;
      }

      const fullPath = path.join(currentDir, dirent.name);
      const relPath = relativePrefix ? `${relativePrefix}/${dirent.name}` : dirent.name;

      // Extra safety guard: ensure we never follow links outside projectDir
      if (!path.resolve(fullPath).startsWith(resolvedBase + path.sep)) {
        continue;
      }

      if (dirent.isDirectory()) {
        nodes.push({
          name: dirent.name,
          path: relPath,
          type: 'directory',
          children: walk(fullPath, relPath),
        });
      } else if (dirent.isFile()) {
        const stats = fs.statSync(fullPath);
        const ext = path.extname(dirent.name).toLowerCase();
        const isSupported = SUPPORTED_EXTENSIONS.has(ext);

        nodes.push({
          name: dirent.name,
          path: relPath,
          type: 'file',
          extension: ext,
          sizeBytes: stats.size,
          isSupported,
        });

        files.push({
          name: dirent.name,
          path: relPath,
          extension: ext,
          sizeBytes: stats.size,
          isSupported,
        });
      }
    }

    return nodes;
  }

  const tree = walk(resolvedBase);
  return { tree, files };
}

module.exports = {
  UPLOADS_ROOT,
  TMP_UPLOAD_DIR,
  PROJECTS_STORAGE_DIR,
  EXCLUDED_DIRS,
  SUPPORTED_EXTENSIONS,
  ensureUploadDirs,
  extractZipSecurely,
  buildProjectFileStructure,
  safeRemoveProjectDir,
  safeRemoveFile,
};
