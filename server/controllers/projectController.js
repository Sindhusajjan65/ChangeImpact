const path = require('path');
const mongoose = require('mongoose');
const Project = require('../models/Project');
const Dependency = require('../models/Dependency');
const Analysis = require('../models/Analysis');
const { projectUploadSchema } = require('../utils/validationSchemas');
const {
  PROJECTS_STORAGE_DIR,
  extractZipSecurely,
  buildProjectFileStructure,
  safeRemoveProjectDir,
  safeRemoveFile,
} = require('../utils/zipExtractor');

/**
 * Escapes special regex characters so user search input cannot break
 * MongoDB regex queries or cause ReDoS attacks.
 */
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Formats a Project Mongoose document into a safe public response object.
 * Never exposes internal server filesystem paths (`storagePath`).
 */
function formatProjectSummary(project) {
  return {
    id: project._id.toString(),
    userId: project.userId.toString(),
    projectName: project.projectName,
    description: project.description,
    originalFileName: project.originalFileName,
    fileCount: project.fileCount,
    supportedFileCount: project.supportedFileCount,
    totalSizeBytes: project.totalSizeBytes,
    excludedEntriesCount: project.excludedEntriesCount,
    uploadDate: project.uploadDate,
    projectStatus: project.projectStatus,
    analysisSummary: project.analysisSummary || null,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

/**
 * Validates that a route parameter is a valid MongoDB ObjectId.
 */
function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id) && new mongoose.Types.ObjectId(id).toString() === id;
}

/**
 * @route   POST /api/projects/upload
 * @desc    Upload a ZIP project archive, securely extract source files,
 *          and save metadata in MongoDB.
 * @access  Private (requires Bearer JWT)
 */
async function uploadProject(req, res, next) {
  const tempZipPath = req.file?.path;
  let extractedDir = null;

  try {
    // 1. Ensure a ZIP file was actually uploaded
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please attach a .zip file to upload.',
      });
    }

    // 2. Validate text fields (projectName, description) using Zod
    const parsed = projectUploadSchema.safeParse(req.body || {});
    if (!parsed.success) {
      const errors = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));
      return res.status(400).json({
        success: false,
        message: errors[0]?.message || 'Invalid project details.',
        errors,
      });
    }

    const { projectName, description } = parsed.data;

    // 3. Pre-generate MongoDB ObjectId so the extraction folder uses the project's unique ID
    const projectId = new mongoose.Types.ObjectId();
    extractedDir = path.join(PROJECTS_STORAGE_DIR, projectId.toString());

    // 4. Securely extract ZIP (checks path traversal, zip bombs, excludes junk folders)
    const extractionStats = extractZipSecurely(tempZipPath, extractedDir);

    // 5. Store metadata in MongoDB linked to the authenticated user
    const safeOriginalName = path.basename(req.file.originalname || 'project.zip');
    const project = await Project.create({
      _id: projectId,
      userId: req.user._id,
      projectName,
      description,
      originalFileName: safeOriginalName,
      storagePath: extractedDir,
      fileCount: extractionStats.fileCount,
      supportedFileCount: extractionStats.supportedFileCount,
      totalSizeBytes: extractionStats.totalSizeBytes,
      excludedEntriesCount: extractionStats.excludedEntriesCount,
      uploadDate: new Date(),
      projectStatus: 'uploaded',
    });

    // Clear extractedDir reference once saved so catch block won't delete it later
    const savedDir = extractedDir;
    extractedDir = null;

    const { tree, files } = buildProjectFileStructure(savedDir);

    return res.status(201).json({
      success: true,
      message: 'Project uploaded and extracted successfully',
      data: {
        project: formatProjectSummary(project),
        fileTree: tree,
        files,
      },
    });
  } catch (error) {
    // Clean up extracted files if MongoDB save or extraction failed
    if (extractedDir) {
      try {
        safeRemoveProjectDir(extractedDir);
      } catch {
        // Best-effort cleanup
      }
    }
    return next(error);
  } finally {
    // ALWAYS remove the temporary uploaded .zip archive
    safeRemoveFile(tempZipPath);
  }
}

/**
 * @route   GET /api/projects
 * @desc    List all projects owned by the logged-in user (supports ?search=...)
 * @access  Private (requires Bearer JWT)
 */
async function getProjects(req, res, next) {
  try {
    const query = { userId: req.user._id };

    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search) {
      query.projectName = { $regex: escapeRegex(search), $options: 'i' };
    }

    const projects = await Project.find(query).sort({ uploadDate: -1 });

    return res.status(200).json({
      success: true,
      message: 'Projects retrieved successfully',
      data: {
        projects: projects.map(formatProjectSummary),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * @route   GET /api/projects/:id
 * @desc    Retrieve a single project's metadata and folder/file structure
 *          (strictly enforces ownership by req.user._id)
 * @access  Private (requires Bearer JWT)
 */
async function getProjectById(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid project ID format.',
      });
    }

    const project = await Project.findOne({
      _id: id,
      userId: req.user._id,
    }).select('+storagePath');

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found.',
      });
    }

    const { tree, files } = buildProjectFileStructure(project.storagePath);

    return res.status(200).json({
      success: true,
      message: 'Project details retrieved successfully',
      data: {
        project: formatProjectSummary(project),
        fileTree: tree,
        files,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * @route   DELETE /api/projects/:id
 * @desc    Delete a project owned by the logged-in user and remove its extracted files
 * @access  Private (requires Bearer JWT)
 */
async function deleteProject(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid project ID format.',
      });
    }

    const project = await Project.findOne({
      _id: id,
      userId: req.user._id,
    }).select('+storagePath');

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found.',
      });
    }

    // Remove extracted source files from disk, then delete Dependency & Project records
    if (project.storagePath) {
      safeRemoveProjectDir(project.storagePath);
    }

    await Dependency.deleteMany({ projectId: project._id });
    await Analysis.deleteMany({ projectId: project._id });
    await Project.deleteOne({ _id: project._id, userId: req.user._id });

    return res.status(200).json({
      success: true,
      message: 'Project and its extracted files deleted successfully',
      data: {
        deletedProjectId: project._id.toString(),
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  uploadProject,
  getProjects,
  getProjectById,
  deleteProject,
};
