const mongoose = require('mongoose');

/**
 * Project schema stores metadata for each uploaded source-code repository.
 *
 * Security design:
 * - userId references the owning User so every query can enforce ownership.
 * - storagePath uses `select: false` AND is removed in `toJSON` so internal
 *   server filesystem paths are NEVER leaked in API responses.
 */
const projectSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Owner userId is required'],
      index: true,
    },
    projectName: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      minlength: [2, 'Project name must be at least 2 characters'],
      maxlength: [100, 'Project name must not exceed 100 characters'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: [500, 'Description must not exceed 500 characters'],
    },
    originalFileName: {
      type: String,
      required: [true, 'Original ZIP filename is required'],
      trim: true,
    },
    storagePath: {
      type: String,
      required: [true, 'Storage path is required'],
      select: false,
    },
    fileCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    supportedFileCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalSizeBytes: {
      type: Number,
      default: 0,
      min: 0,
    },
    excludedEntriesCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    uploadDate: {
      type: Date,
      default: Date.now,
    },
    projectStatus: {
      type: String,
      enum: ['uploaded', 'analyzed', 'error'],
      default: 'uploaded',
    },
    analysisSummary: {
      totalSourceFiles: { type: Number, default: 0 },
      totalDependencies: { type: Number, default: 0 },
      parsedFilesCount: { type: Number, default: 0 },
      parsingErrorCount: { type: Number, default: 0 },
      unresolvedCount: { type: Number, default: 0 },
      externalPackagesCount: { type: Number, default: 0 },
      parsingErrors: { type: [mongoose.Schema.Types.Mixed], default: [] },
      unresolvedDependencies: { type: [mongoose.Schema.Types.Mixed], default: [] },
      externalDependencies: { type: [String], default: [] },
      lastAnalyzedAt: { type: Date, default: null },
    },
  },
  {
    timestamps: true,
  }
);

projectSchema.set('toJSON', {
  transform: (doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    delete ret.storagePath;
    return ret;
  },
});

const Project = mongoose.model('Project', projectSchema);

module.exports = Project;
