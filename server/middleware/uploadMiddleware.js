const crypto = require('crypto');
const path = require('path');
const multer = require('multer');
const { TMP_UPLOAD_DIR, ensureUploadDirs } = require('../utils/zipExtractor');

// Maximum ZIP upload size: 10 MB
const MAX_ZIP_SIZE_BYTES = 10 * 1024 * 1024;

// Common MIME types browsers send for .zip files
const ALLOWED_MIME_TYPES = new Set([
  'application/zip',
  'application/x-zip-compressed',
  'multipart/x-zip',
  'application/octet-stream', // Some browsers/OSes send this generic type for .zip
]);

ensureUploadDirs();

/**
 * Configure Multer disk storage:
 * - Saves uploads temporarily inside server/uploads/tmp/
 * - Always generates a random UUID filename so user-supplied filenames
 *   cannot cause collisions or path traversal on disk.
 */
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureUploadDirs();
    cb(null, TMP_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${crypto.randomUUID()}.zip`;
    cb(null, uniqueName);
  },
});

/**
 * Accepts ONLY .zip files with an allowed MIME type.
 */
function zipFileFilter(req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (ext !== '.zip') {
    const err = new Error('Only .zip files are allowed. Please compress your project as a ZIP archive.');
    err.statusCode = 400;
    return cb(err, false);
  }

  if (!ALLOWED_MIME_TYPES.has(mime)) {
    const err = new Error(`Unsupported file type (${mime}). Please upload a valid ZIP archive.`);
    err.statusCode = 400;
    return cb(err, false);
  }

  return cb(null, true);
}

const upload = multer({
  storage,
  fileFilter: zipFileFilter,
  limits: {
    fileSize: MAX_ZIP_SIZE_BYTES,
    files: 1,
  },
});

/**
 * Express middleware wrapper that invokes Multer and converts Multer errors
 * into clean, user-friendly JSON responses with consistent format.
 */
function handleZipUpload(req, res, next) {
  upload.single('projectZip')(req, res, (err) => {
    if (!err) {
      return next();
    }

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          success: false,
          message: 'ZIP file is too large. Maximum allowed upload size is 10 MB.',
        });
      }

      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({
          success: false,
          message: 'Please upload a single ZIP file using the field name "projectZip".',
        });
      }

      return res.status(400).json({
        success: false,
        message: err.message || 'File upload failed.',
      });
    }

    return res.status(err.statusCode || 400).json({
      success: false,
      message: err.message || 'Invalid file upload.',
    });
  });
}

module.exports = {
  handleZipUpload,
  MAX_ZIP_SIZE_BYTES,
};
