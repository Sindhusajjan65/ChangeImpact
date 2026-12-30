const mongoose = require('mongoose');
const Analysis = require('../models/Analysis');

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id) && new mongoose.Types.ObjectId(id).toString() === id;
}

/**
 * Formats an Analysis report document for safe API responses.
 */
function formatReport(report) {
  const projectObj =
    report.projectId && typeof report.projectId === 'object' && report.projectId.projectName
      ? report.projectId
      : null;

  return {
    id: report._id.toString(),
    userId: report.userId.toString(),
    projectId: projectObj ? projectObj._id.toString() : report.projectId.toString(),
    projectName: projectObj ? projectObj.projectName : undefined,
    originalFileName: projectObj ? projectObj.originalFileName : undefined,
    changedFile: report.changedFile,
    totalFiles: report.totalFiles,
    totalDependencies: report.totalDependencies,
    directDependents: report.directDependents,
    indirectDependents: report.indirectDependents,
    affectedFiles: report.affectedFiles,
    totalAffectedFiles: report.affectedFiles.length,
    maxDepth: report.maxDepth,
    hasCircularDependency: report.hasCircularDependency,
    dependencyPaths: report.affectedFiles.map((item) => item.path),
    riskScore: report.riskScore,
    riskLevel: report.riskLevel,
    isCentralFile: report.isCentralFile,
    scoreBreakdown: report.scoreBreakdown,
    riskReasons: report.riskReasons,
    suggestedReviewFiles: report.suggestedReviewFiles,
    testingRecommendations: report.testingRecommendations,
    disclaimer:
      'Static-analysis-based impact estimate only; does not guarantee detection of all runtime effects or bugs.',
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
  };
}

/**
 * @route   GET /api/reports
 * @desc    List all analysis reports belonging to the authenticated user.
 *          Supports ?riskLevel=Low|Medium|High, ?projectId=<id>,
 *          and ?sort=newest|oldest|highestRisk|lowestRisk.
 * @access  Private
 */
async function getReports(req, res, next) {
  try {
    const filter = { userId: req.user._id };

    const { riskLevel, projectId, sort } = req.query;

    if (riskLevel && ['Low', 'Medium', 'High'].includes(riskLevel)) {
      filter.riskLevel = riskLevel;
    }

    if (projectId) {
      if (!isValidObjectId(projectId)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid projectId filter format.',
        });
      }
      filter.projectId = projectId;
    }

    let sortSpec = { createdAt: -1 };
    if (sort === 'oldest') sortSpec = { createdAt: 1 };
    if (sort === 'highestRisk') sortSpec = { riskScore: -1, createdAt: -1 };
    if (sort === 'lowestRisk') sortSpec = { riskScore: 1, createdAt: -1 };

    const reports = await Analysis.find(filter)
      .sort(sortSpec)
      .populate('projectId', 'projectName originalFileName');

    return res.status(200).json({
      success: true,
      message: 'Analysis reports retrieved successfully',
      data: {
        totalReports: reports.length,
        reports: reports.map(formatReport),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * @route   GET /api/reports/:id
 * @desc    Retrieve a single analysis report owned by the authenticated user.
 * @access  Private (owner only)
 */
async function getReportById(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid report ID format.',
      });
    }

    const report = await Analysis.findOne({
      _id: id,
      userId: req.user._id,
    }).populate('projectId', 'projectName originalFileName');

    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Analysis report not found.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Analysis report retrieved successfully',
      data: {
        report: formatReport(report),
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * @route   DELETE /api/reports/:id
 * @desc    Delete an analysis report owned by the authenticated user.
 * @access  Private (owner only)
 */
async function deleteReport(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid report ID format.',
      });
    }

    const report = await Analysis.findOne({
      _id: id,
      userId: req.user._id,
    });

    if (!report) {
      return res.status(404).json({
        success: false,
        message: 'Analysis report not found.',
      });
    }

    await Analysis.deleteOne({ _id: report._id, userId: req.user._id });

    return res.status(200).json({
      success: true,
      message: 'Analysis report deleted successfully',
      data: {
        deletedReportId: report._id.toString(),
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getReports,
  getReportById,
  deleteReport,
  formatReport,
};
