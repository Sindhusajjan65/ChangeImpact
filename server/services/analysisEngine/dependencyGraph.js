/**
 * Builds a deduplicated directed dependency graph.
 *
 * CONSISTENT EDGE DIRECTION (used across Stage 4, Stage 5 BFS, and Stage 6 UI):
 *
 *   sourceFile  ──▶  targetFile
 *
 * Example:
 *   userController.js contains: import { login } from "../services/authService.js";
 *   Therefore:
 *     sourceFile = "src/services/authService.js"       (the imported file)
 *     targetFile = "src/controllers/userController.js" (the dependent file)
 *     edge: authService.js → userController.js
 *
 * Meaning: "targetFile depends on sourceFile. If sourceFile changes,
 *           targetFile may be affected."
 */
function buildDependencyGraph(sourceFiles, rawEdges) {
  const nodes = Array.from(new Set(sourceFiles)).sort();
  const seenEdgeKeys = new Set();
  const edges = [];

  // adjacencyList[file] = files that DEPEND on `file` (outgoing impact edges)
  const adjacencyList = {};
  // reverseAdjacencyList[file] = files that `file` IMPORTS (incoming dependencies)
  const reverseAdjacencyList = {};

  for (const node of nodes) {
    adjacencyList[node] = [];
    reverseAdjacencyList[node] = [];
  }

  for (const edge of rawEdges) {
    const { sourceFile, targetFile, dependencyType } = edge;

    if (!sourceFile || !targetFile) continue;

    // Skip self-imports so graph traversal stays clean
    if (sourceFile === targetFile) continue;

    // Deduplicate identical directed relationships (sourceFile -> targetFile)
    const edgeKey = `${sourceFile}::${targetFile}`;
    if (seenEdgeKeys.has(edgeKey)) {
      continue;
    }
    seenEdgeKeys.add(edgeKey);

    edges.push({
      sourceFile,
      targetFile,
      dependencyType,
    });

    if (!adjacencyList[sourceFile]) adjacencyList[sourceFile] = [];
    if (!reverseAdjacencyList[targetFile]) reverseAdjacencyList[targetFile] = [];

    adjacencyList[sourceFile].push(targetFile);
    reverseAdjacencyList[targetFile].push(sourceFile);
  }

  // Sort adjacency arrays for deterministic output in tests and UI
  for (const key of Object.keys(adjacencyList)) {
    adjacencyList[key].sort();
  }
  for (const key of Object.keys(reverseAdjacencyList)) {
    reverseAdjacencyList[key].sort();
  }

  return {
    edgeDirection: 'sourceFile -> targetFile (targetFile depends on sourceFile)',
    nodes,
    edges,
    adjacencyList,
    reverseAdjacencyList,
  };
}

/**
 * Reconstructs adjacency lists from Dependency documents already loaded from MongoDB.
 */
function buildAdjacencyFromDependencies(nodes, dependencies) {
  const adjacencyList = {};
  const reverseAdjacencyList = {};

  for (const node of nodes) {
    adjacencyList[node] = [];
    reverseAdjacencyList[node] = [];
  }

  for (const dep of dependencies) {
    if (!adjacencyList[dep.sourceFile]) adjacencyList[dep.sourceFile] = [];
    if (!reverseAdjacencyList[dep.targetFile]) reverseAdjacencyList[dep.targetFile] = [];

    adjacencyList[dep.sourceFile].push(dep.targetFile);
    reverseAdjacencyList[dep.targetFile].push(dep.sourceFile);
  }

  for (const key of Object.keys(adjacencyList)) {
    adjacencyList[key].sort();
  }
  for (const key of Object.keys(reverseAdjacencyList)) {
    reverseAdjacencyList[key].sort();
  }

  return { adjacencyList, reverseAdjacencyList };
}

module.exports = {
  buildDependencyGraph,
  buildAdjacencyFromDependencies,
};
