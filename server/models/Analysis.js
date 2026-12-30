const mongoose = require('mongoose');

const affectedFileSchema = new mongoose.Schema(
  {
    file: { type: String, required: true },
    depth: { type: Number, required: true, min: 1 },
    impactType: { type: String, enum: ['direct', 'indirect'], required: true },
    path: { type: [String], required: true },
  },
  { _id: false }
);

/**
 * Analysis schema persists each change-impact simulation report in MongoDB.
 * Every report belongs strictly to the authenticated user (`userId`).
 */
const analysisSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required'],
      index: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'projectId is required'],
      index: true,
    },
    changedFile: {
      type: String,
      required: [true, 'changedFile is required'],
      trim: true,
    },
    totalFiles: {
      type: Number,
      required: true,
      min: 0,
    },
    totalDependencies: {
      type: Number,
      required: true,
      min: 0,
    },
    directDependents: {
      type: [String],
      default: [],
    },
    indirectDependents: {
      type: [String],
      default: [],
    },
    affectedFiles: {
      type: [affectedFileSchema],
      default: [],
    },
    maxDepth: {
      type: Number,
      default: 0,
      min: 0,
    },
    hasCircularDependency: {
      type: Boolean,
      default: false,
    },
    riskScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    riskLevel: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      required: true,
    },
    isCentralFile: {
      type: Boolean,
      default: false,
    },
    scoreBreakdown: {
      directScore: { type: Number, default: 0 },
      indirectScore: { type: Number, default: 0 },
      affectedRatioScore: { type: Number, default: 0 },
      depthScore: { type: Number, default: 0 },
      centralityScore: { type: Number, default: 0 },
    },
    riskReasons: {
      type: [String],
      default: [],
    },
    suggestedReviewFiles: {
      type: [String],
      default: [],
    },
    testingRecommendations: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

analysisSchema.set('toJSON', {
  transform: (doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

const Analysis = mongoose.model('Analysis', analysisSchema);

module.exports = Analysis;
