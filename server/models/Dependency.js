const mongoose = require('mongoose');

/**
 * Dependency stores one directed static-analysis relationship in MongoDB.
 *
 * CONSISTENT EDGE DIRECTION:
 *   sourceFile  ──▶  targetFile
 *
 * Example:
 *   If `src/controllers/userController.js` imports `src/services/authService.js`:
 *     - sourceFile = "src/services/authService.js"       (the imported file)
 *     - targetFile = "src/controllers/userController.js" (the dependent file)
 *
 *   When sourceFile changes, targetFile may be affected.
 */
const dependencySchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'projectId is required'],
      index: true,
    },
    sourceFile: {
      type: String,
      required: [true, 'sourceFile is required'],
      trim: true,
    },
    targetFile: {
      type: String,
      required: [true, 'targetFile is required'],
      trim: true,
    },
    dependencyType: {
      type: String,
      enum: [
        'es-import',
        'es-type-import',
        'es-reexport',
        'commonjs-require',
        'dynamic-import',
      ],
      required: [true, 'dependencyType is required'],
    },
  },
  {
    timestamps: true,
  }
);

// Database-level protection against duplicate edges within the same project
dependencySchema.index(
  { projectId: 1, sourceFile: 1, targetFile: 1 },
  { unique: true }
);

dependencySchema.set('toJSON', {
  transform: (doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

const Dependency = mongoose.model('Dependency', dependencySchema);

module.exports = Dependency;
