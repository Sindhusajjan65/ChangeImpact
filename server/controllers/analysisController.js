const mongoose = require('mongoose');
const Project = require('../models/Project');
const Dependency = require('../models/Dependency');
const Analysis = require('../models/Analysis');
const { buildProjectFileStructure } = require('../utils/zipExtractor');
const { analyzeProjectDirectory } = require('../services/analysisEngine');
const { buildAdjacencyFromDependencies } = require('../services/analysisEngine/dependencyGraph');
const { analyzeChangeImpact } = require('../services/analysisEngine/impactAnalyzer');
const { assessRisk } = require('../services/analysisEngine/riskAnalyzer');
const { generateTestingRecommendations } = require('../services/analysisEngine/testingRecommendations');
const { formatReport } = require('./reportController');

const EDGE_DIRECTION_LABEL = 'sourceFile -> targetFile (targetFile depends on sourceFile)';

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id) && new mongoose.Types.ObjectId(id).toString() === id;
}

/**
 * Helper to validate projectId format and verify the project belongs to req.user.
 * Returns the Project document (including internal storagePath) or sends 400/404.
 */
async function findOwnedProjectOrRespond(projectId, userId, res) {
  if (!isValidObjectId(projectId)) {
    res.status(400).json({
      success: false,
      message: 'Invalid project ID format.',
    });
    return null;
  }

  const project = await Project.findOne({
    _id: projectId,
    userId,
  }).select('+storagePath');

  if (!project) {
    res.status(404).json({
      success: false,
      message: 'Project not found.',
    });
    return null;
  }

  return project;
}

/**
 * @route   POST /api/analysis/:projectId/analyze
 * @desc    Runs AST static analysis on the project's extracted JS/TS files,
 *          persists deduplicated directed dependencies in MongoDB, and returns
 *          a full analysis summary.
 * @access  Private (owner only)
 */
async function analyzeProject(req, res, next) {
  try {
    const project = await findOwnedProjectOrRespond(
      req.params.projectId,
      req.user._id,
      res
    );
    if (!project) return;

    // 1. Run static analysis engine on actual extracted source files
    const result = analyzeProjectDirectory(project.storagePath);

    // 2. Replace any previous dependency records for this project cleanly
    await Dependency.deleteMany({ projectId: project._id });

    let savedDependencies = [];
    if (result.dependencies.length > 0) {
      const docsToInsert = result.dependencies.map((edge) => ({
        projectId: project._id,
        sourceFile: edge.sourceFile,
        targetFile: edge.targetFile,
        dependencyType: edge.dependencyType,
      }));
      savedDependencies = await Dependency.insertMany(docsToInsert);
    }

    // 3. Persist summary snapshot on the Project document
    const lastAnalyzedAt = new Date();
    project.projectStatus = 'analyzed';
    project.analysisSummary = {
      ...result.summary,
      parsingErrors: result.parsingErrors,
      unresolvedDependencies: result.unresolvedDependencies,
      externalDependencies: result.externalDependencies,
      lastAnalyzedAt,
    };
    await project.save();

    return res.status(200).json({
      success: true,
      message: 'Analysis completed successfully',
      data: {
        projectId: project._id.toString(),
        projectName: project.projectName,
        edgeDirection: EDGE_DIRECTION_LABEL,
        summary: {
          ...result.summary,
          lastAnalyzedAt,
        },
        nodes: result.nodes,
        dependencies: savedDependencies.map((d) => ({
          id: d._id.toString(),
          projectId: d.projectId.toString(),
          sourceFile: d.sourceFile,
          targetFile: d.targetFile,
          dependencyType: d.dependencyType,
        })),
        adjacencyList: result.adjacencyList,
        reverseAdjacencyList: result.reverseAdjacencyList,
        parsingErrors: result.parsingErrors,
        unresolvedDependencies: result.unresolvedDependencies,
        externalDependencies: result.externalDependencies,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * @route   GET /api/analysis/:projectId/dependencies
 * @desc    Retrieves stored dependency edges and graph adjacency lists from MongoDB.
 * @access  Private (owner only)
 */
async function getProjectDependencies(req, res, next) {
  try {
    const project = await findOwnedProjectOrRespond(
      req.params.projectId,
      req.user._id,
      res
    );
    if (!project) return;

    const dependencies = await Dependency.find({ projectId: project._id }).sort({
      sourceFile: 1,
      targetFile: 1,
    });

    const { files: allProjectFiles } = buildProjectFileStructure(project.storagePath);
    const sourceFilePaths = allProjectFiles
      .filter((f) => f.isSupported)
      .map((f) => f.path)
      .sort();

    const formattedDeps = dependencies.map((d) => ({
      id: d._id.toString(),
      projectId: d.projectId.toString(),
      sourceFile: d.sourceFile,
      targetFile: d.targetFile,
      dependencyType: d.dependencyType,
    }));

    const { adjacencyList, reverseAdjacencyList } = buildAdjacencyFromDependencies(
      sourceFilePaths,
      formattedDeps
    );

    const summary = project.analysisSummary || {
      totalSourceFiles: sourceFilePaths.length,
      totalDependencies: formattedDeps.length,
      parsedFilesCount: 0,
      parsingErrorCount: 0,
      unresolvedCount: 0,
      externalPackagesCount: 0,
      parsingErrors: [],
      unresolvedDependencies: [],
      externalDependencies: [],
      lastAnalyzedAt: null,
    };

    return res.status(200).json({
      success: true,
      message: 'Dependencies retrieved successfully',
      data: {
        projectId: project._id.toString(),
        projectName: project.projectName,
        projectStatus: project.projectStatus,
        edgeDirection: EDGE_DIRECTION_LABEL,
        summary: {
          totalSourceFiles: summary.totalSourceFiles,
          totalDependencies: formattedDeps.length,
          parsedFilesCount: summary.parsedFilesCount,
          parsingErrorCount: summary.parsingErrorCount,
          unresolvedCount: summary.unresolvedCount,
          externalPackagesCount: summary.externalPackagesCount,
          lastAnalyzedAt: summary.lastAnalyzedAt,
        },
        nodes: sourceFilePaths,
        dependencies: formattedDeps,
        adjacencyList,
        reverseAdjacencyList,
        parsingErrors: summary.parsingErrors || [],
        unresolvedDependencies: summary.unresolvedDependencies || [],
        externalDependencies: summary.externalDependencies || [],
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * @route   GET /api/analysis/:projectId/files
 * @desc    Lists supported JS/TS source files for a project (supports ?search=...),
 *          enriched with direct dependency and dependent counts from MongoDB.
 * @access  Private (owner only)
 */
async function getProjectFiles(req, res, next) {
  try {
    const project = await findOwnedProjectOrRespond(
      req.params.projectId,
      req.user._id,
      res
    );
    if (!project) return;

    const { files: allProjectFiles } = buildProjectFileStructure(project.storagePath);
    const dependencies = await Dependency.find({ projectId: project._id });

    // Count how many files each file depends on (importsCount)
    // and how many files depend on it (dependentsCount)
    const importsCountMap = {};
    const dependentsCountMap = {};

    for (const dep of dependencies) {
      dependentsCountMap[dep.sourceFile] = (dependentsCountMap[dep.sourceFile] || 0) + 1;
      importsCountMap[dep.targetFile] = (importsCountMap[dep.targetFile] || 0) + 1;
    }

    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    let sourceFiles = allProjectFiles
      .filter((f) => f.isSupported)
      .map((f) => ({
        name: f.name,
        path: f.path,
        extension: f.extension,
        sizeBytes: f.sizeBytes,
        importsCount: importsCountMap[f.path] || 0,
        dependentsCount: dependentsCountMap[f.path] || 0,
      }))
      .sort((a, b) => a.path.localeCompare(b.path));

    if (search) {
      sourceFiles = sourceFiles.filter(
        (f) => f.path.toLowerCase().includes(search) || f.name.toLowerCase().includes(search)
      );
    }

    return res.status(200).json({
      success: true,
      message: 'Source files retrieved successfully',
      data: {
        projectId: project._id.toString(),
        projectStatus: project.projectStatus,
        totalFiles: sourceFiles.length,
        files: sourceFiles,
      },
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * @route   POST /api/analysis/:projectId/impact
 * @desc    Simulates a change to a selected source file using BFS traversal
 *          over real stored dependencies, computes rule-based risk score (0-100),
 *          generates testing recommendations, and saves an Analysis report.
 * @access  Private (owner only)
 */
async function runImpactAnalysis(req, res, next) {
  try {
    const project = await findOwnedProjectOrRespond(
      req.params.projectId,
      req.user._id,
      res
    );
    if (!project) return;

    const normalizedChangedFile = req.body.changedFile.replace(/\\/g, '/').replace(/^\.\//, '');

    // 1. Confirm the requested file actually exists as a supported JS/TS file in the project
    const { files: allProjectFiles } = buildProjectFileStructure(project.storagePath);
    const sourceFilePaths = allProjectFiles
      .filter((f) => f.isSupported)
      .map((f) => f.path)
      .sort();

    if (!sourceFilePaths.includes(normalizedChangedFile)) {
      return res.status(400).json({
        success: false,
        message: `File "${normalizedChangedFile}" was not found among the project's supported JS/TS source files.`,
      });
    }

    // 2. Load real stored dependency edges from MongoDB (never hardcoded!)
    const dependencies = await Dependency.find({ projectId: project._id });
    const { adjacencyList } = buildAdjacencyFromDependencies(sourceFilePaths, dependencies);

    // 3. Run BFS traversal to identify direct & indirect dependents safely
    const impactResult = analyzeChangeImpact(normalizedChangedFile, adjacencyList);

    // 4. Calculate transparent 0-100 heuristic risk score & explanations
    const riskResult = assessRisk({
      impactResult,
      totalFiles: sourceFilePaths.length,
      adjacencyList,
    });

    // 5. Generate rule-based suggested testing checks
    const testingRecommendations = generateTestingRecommendations(impactResult);

    // 6. Persist the Analysis report in MongoDB linked to user & project
    const reportDoc = await Analysis.create({
      userId: req.user._id,
      projectId: project._id,
      changedFile: normalizedChangedFile,
      totalFiles: sourceFilePaths.length,
      totalDependencies: dependencies.length,
      directDependents: impactResult.directDependents,
      indirectDependents: impactResult.indirectDependents,
      affectedFiles: impactResult.affectedFiles,
      maxDepth: impactResult.maxDepth,
      hasCircularDependency: impactResult.hasCircularDependency,
      riskScore: riskResult.riskScore,
      riskLevel: riskResult.riskLevel,
      isCentralFile: riskResult.isCentralFile,
      scoreBreakdown: riskResult.scoreBreakdown,
      riskReasons: riskResult.riskReasons,
      suggestedReviewFiles: riskResult.suggestedReviewFiles,
      testingRecommendations,
    });

    // Attach projectName for immediate display in frontend response
    await reportDoc.populate('projectId', 'projectName originalFileName');

    return res.status(201).json({
      success: true,
      message: 'Impact analysis completed successfully',
      data: {
        report: formatReport(reportDoc),
        edgeDirection: EDGE_DIRECTION_LABEL,
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  analyzeProject,
  getProjectDependencies,
  getProjectFiles,
  runImpactAnalysis,
};
