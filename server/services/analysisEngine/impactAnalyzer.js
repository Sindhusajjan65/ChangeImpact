/**
 * Breadth-First Search (BFS) Change Impact Analyzer.
 *
 * Uses the project's consistent directed edge convention:
 *   sourceFile ──▶ targetFile  ("targetFile depends on sourceFile")
 *
 * Example:
 *   authService.js ──▶ userController.js ──▶ userRoutes.js
 *
 * Starting from `authService.js` (depth 0):
 *   - Level 1 (direct dependent):   userController.js  (depth 1)
 *   - Level 2 (indirect dependent): userRoutes.js      (depth 2)
 *
 * Circular dependency safety:
 *   A `visited` Set ensures every file is processed at most once,
 *   preventing infinite loops on cycles such as A -> B -> A.
 *
 * Diamond graph accuracy:
 *   A cycle is flagged ONLY when an edge points back to an ancestor
 *   in the CURRENT traversal path (`path.includes(dependent)`), so
 *   non-circular diamond graphs (A -> B -> D, A -> C -> D) are NOT
 *   misreported as circular.
 */
function analyzeChangeImpact(changedFile, adjacencyList = {}) {
  const visited = new Set([changedFile]);
  const queue = [{ file: changedFile, depth: 0, path: [changedFile] }];
  let head = 0;

  const directDependents = [];
  const indirectDependents = [];
  const affectedFiles = [];
  let maxDepth = 0;
  let hasCircularDependency = false;

  while (head < queue.length) {
    const current = queue[head++];
    const neighbors = adjacencyList[current.file] || [];

    for (const dependent of neighbors) {
      // Check for an actual cycle back to an ancestor in this path
      if (current.path.includes(dependent)) {
        hasCircularDependency = true;
        continue;
      }

      // Skip files already reached via a shorter (or equal) BFS path
      if (visited.has(dependent)) {
        continue;
      }

      visited.add(dependent);

      const nextDepth = current.depth + 1;
      const nextPath = [...current.path, dependent];
      const impactType = nextDepth === 1 ? 'direct' : 'indirect';

      if (nextDepth === 1) {
        directDependents.push(dependent);
      } else {
        indirectDependents.push(dependent);
      }

      affectedFiles.push({
        file: dependent,
        depth: nextDepth,
        impactType,
        path: nextPath,
      });

      if (nextDepth > maxDepth) {
        maxDepth = nextDepth;
      }

      queue.push({
        file: dependent,
        depth: nextDepth,
        path: nextPath,
      });
    }
  }

  directDependents.sort();
  indirectDependents.sort();
  affectedFiles.sort((a, b) => {
    if (a.depth !== b.depth) return a.depth - b.depth;
    return a.file.localeCompare(b.file);
  });

  const dependencyPaths = affectedFiles.map((item) => item.path);

  return {
    changedFile,
    directDependents,
    indirectDependents,
    affectedFiles,
    totalAffectedFiles: affectedFiles.length,
    maxDepth,
    dependencyPaths,
    hasCircularDependency,
    analyzedAt: new Date().toISOString(),
  };
}

module.exports = {
  analyzeChangeImpact,
};
