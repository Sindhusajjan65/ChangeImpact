/**
 * Transparent Rule-Based Risk Assessment Engine (0–100).
 *
 * IMPORTANT DISCLAIMER:
 * This score is a static-analysis heuristic that summarizes how widely
 * connected a file is in the dependency graph. It is NOT a scientifically
 * validated probability that a change will cause a bug.
 *
 * Documented formula (sum of 5 weighted factors, clamped to 0–100):
 *   1. Direct dependents count   (max 30 pts): min(30, (direct / 5) * 30)
 *   2. Indirect dependents count (max 20 pts): min(20, (indirect / 8) * 20)
 *   3. Total affected ratio      (max 20 pts): min(20, (totalAffected / max(1, totalFiles - 1)) * 20)
 *   4. Max dependency depth      (max 15 pts): min(15, (maxDepth / 4) * 15)
 *   5. Centrality                (max 15 pts):
 *        - Out-degree centrality relative to the project's most depended-on file (max 10 pts)
 *        - Core/shared module name indicator (5 pts)
 *
 * Risk Level Thresholds:
 *   -  0–30: Low
 *   - 31–65: Medium
 *   - 66–100: High
 */
const CORE_FILE_KEYWORDS = [
  'auth',
  'config',
  'db',
  'database',
  'middleware',
  'server',
  'app',
  'router',
  'routes',
  'store',
  'context',
  'constants',
];

function isCoreFileName(filePath) {
  const lower = (filePath || '').toLowerCase();
  const segments = lower.split('/');
  const baseName = segments[segments.length - 1] || '';

  if (baseName.startsWith('index.')) {
    return true;
  }

  return CORE_FILE_KEYWORDS.some((keyword) => lower.includes(keyword));
}

function getRiskLevel(score) {
  if (score >= 66) return 'High';
  if (score >= 31) return 'Medium';
  return 'Low';
}

function assessRisk({ impactResult, totalFiles, adjacencyList = {} }) {
  const directCount = impactResult.directDependents.length;
  const indirectCount = impactResult.indirectDependents.length;
  const totalAffected = impactResult.totalAffectedFiles;
  const maxDepth = impactResult.maxDepth;
  const changedFile = impactResult.changedFile;

  // 1. Direct dependents score (max 30)
  const directScore = Math.min(30, (directCount / 5) * 30);

  // 2. Indirect dependents score (max 20)
  const indirectScore = Math.min(20, (indirectCount / 8) * 20);

  // 3. Total affected ratio score (max 20)
  const otherFilesCount = Math.max(1, totalFiles - 1);
  const affectedRatio = totalFiles > 1 ? totalAffected / otherFilesCount : 0;
  const affectedRatioScore = Math.min(20, affectedRatio * 20);

  // 4. Maximum dependency depth score (max 15)
  const depthScore = Math.min(15, (maxDepth / 4) * 15);

  // 5. Centrality score (max 15)
  let maxOutDegreeInProject = 0;
  for (const key of Object.keys(adjacencyList)) {
    const degree = (adjacencyList[key] || []).length;
    if (degree > maxOutDegreeInProject) {
      maxOutDegreeInProject = degree;
    }
  }

  const degreeShare =
    maxOutDegreeInProject > 0 ? directCount / maxOutDegreeInProject : 0;
  const coreBonus = isCoreFileName(changedFile) && totalAffected > 0 ? 5 : 0;
  const centralityScore = Math.min(15, degreeShare * 10 + coreBonus);

  const isCentralFile =
    directCount > 0 && (degreeShare >= 0.7 || (directCount >= 3 && affectedRatio >= 0.3));

  const rawScore =
    directScore + indirectScore + affectedRatioScore + depthScore + centralityScore;
  const riskScore = Math.max(0, Math.min(100, Math.round(rawScore)));
  const riskLevel = getRiskLevel(riskScore);

  // Build plain-language explanations for why the score reached this level
  const riskReasons = [];

  if (totalAffected === 0) {
    riskReasons.push(
      'No other source files import or depend on this file based on static analysis.'
    );
  } else {
    riskReasons.push(
      `${directCount} file(s) directly depend on ${changedFile}.`
    );

    if (indirectCount > 0) {
      riskReasons.push(
        `${indirectCount} additional file(s) depend on it indirectly, creating a ripple effect up to depth ${maxDepth}.`
      );
    }

    const pct = Math.round(affectedRatio * 100);
    riskReasons.push(
      `${totalAffected} of ${otherFilesCount} other source file(s) (${pct}%) could potentially be affected.`
    );
  }

  if (isCentralFile) {
    riskReasons.push(
      'This file acts as a central dependency hub relative to other files in the project.'
    );
  }

  if (coreBonus > 0) {
    riskReasons.push(
      'The file path suggests a shared or core module (e.g., auth, config, middleware, routes, or index barrel).'
    );
  }

  if (impactResult.hasCircularDependency) {
    riskReasons.push(
      'A circular dependency cycle was detected along the impact path, which can make changes harder to isolate and test.'
    );
  }

  // Prioritize changed file + direct dependents + deepest indirect files for review
  const reviewSet = new Set([changedFile, ...impactResult.directDependents]);
  const deepestIndirect = [...impactResult.affectedFiles]
    .filter((f) => f.impactType === 'indirect')
    .sort((a, b) => b.depth - a.depth || a.file.localeCompare(b.file))
    .slice(0, 5)
    .map((f) => f.file);

  for (const file of deepestIndirect) {
    reviewSet.add(file);
  }

  return {
    riskScore,
    riskLevel,
    isCentralFile,
    scoreBreakdown: {
      directScore: Math.round(directScore * 10) / 10,
      indirectScore: Math.round(indirectScore * 10) / 10,
      affectedRatioScore: Math.round(affectedRatioScore * 10) / 10,
      depthScore: Math.round(depthScore * 10) / 10,
      centralityScore: Math.round(centralityScore * 10) / 10,
    },
    riskReasons,
    suggestedReviewFiles: Array.from(reviewSet),
    disclaimer:
      'Risk scores are static-analysis-based impact estimates and do not represent a scientifically validated probability of bugs.',
  };
}

module.exports = {
  assessRisk,
  getRiskLevel,
};
