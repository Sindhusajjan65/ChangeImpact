const fs = require('fs');
const path = require('path');
const { buildProjectFileStructure } = require('../../utils/zipExtractor');
const { parseSourceFile } = require('./parser');
const { resolveImportPath, normalizePosixPath } = require('./dependencyResolver');
const { buildDependencyGraph } = require('./dependencyGraph');

/**
 * Orchestrates Stage 4 static source-code analysis for an extracted project directory:
 * 1. Discovers all supported JS/TS source files.
 * 2. Parses each file into an AST with @babel/parser (gracefully records syntax errors).
 * 3. Resolves relative imports/re-exports/require() calls to actual project files.
 * 4. Builds a deduplicated directed graph (importedFile -> dependentFile).
 * 5. Returns a complete summary, dependencies, errors, and unresolved imports.
 */
function analyzeProjectDirectory(projectDir) {
  const { files: allProjectFiles } = buildProjectFileStructure(projectDir);

  // Filter down to supported JavaScript/TypeScript files
  const supportedFiles = allProjectFiles.filter((file) => file.isSupported);
  const sourceFilePaths = supportedFiles.map((file) => normalizePosixPath(file.path));

  // Build a Set of ALL project file paths for fast resolution lookup
  const allKnownFilesSet = new Set(allProjectFiles.map((f) => normalizePosixPath(f.path)));

  const rawEdges = [];
  const parsingErrors = [];
  const unresolvedDependencies = [];
  const externalSet = new Set();
  const fileMetadata = [];
  let parsedFilesCount = 0;

  for (const filePath of sourceFilePaths) {
    const absolutePath = path.join(projectDir, filePath);

    let code;
    try {
      code = fs.readFileSync(absolutePath, 'utf8');
    } catch (readError) {
      parsingErrors.push({
        filePath,
        message: `Could not read file: ${readError.message}`,
        line: null,
        column: null,
      });
      fileMetadata.push({
        path: filePath,
        parsed: false,
        exports: [],
      });
      continue;
    }

    const parseResult = parseSourceFile(code, filePath);

    if (!parseResult.ok) {
      // Record syntax error and CONTINUE analyzing all remaining files
      parsingErrors.push(parseResult.error);
      fileMetadata.push({
        path: filePath,
        parsed: false,
        exports: [],
      });
      continue;
    }

    parsedFilesCount += 1;
    fileMetadata.push({
      path: filePath,
      parsed: true,
      exports: parseResult.exports,
    });

    for (const imp of parseResult.imports) {
      const resolution = resolveImportPath(filePath, imp.source, allKnownFilesSet);

      if (resolution.status === 'external') {
        externalSet.add(imp.source);
        continue;
      }

      if (resolution.status === 'unresolved') {
        unresolvedDependencies.push({
          filePath,
          importSpecifier: imp.source,
          dependencyType: imp.dependencyType,
          line: imp.line,
        });
        continue;
      }

      // IMPORTANT EDGE DIRECTION:
      // `filePath` imports `resolution.resolvedPath`, so `filePath` DEPENDS ON `resolution.resolvedPath`.
      // Edge: resolvedPath (sourceFile) -> filePath (targetFile)
      rawEdges.push({
        sourceFile: resolution.resolvedPath,
        targetFile: filePath,
        dependencyType: imp.dependencyType,
      });
    }
  }

  const graph = buildDependencyGraph(sourceFilePaths, rawEdges);

  const summary = {
    totalSourceFiles: sourceFilePaths.length,
    totalDependencies: graph.edges.length,
    parsedFilesCount,
    parsingErrorCount: parsingErrors.length,
    unresolvedCount: unresolvedDependencies.length,
    externalPackagesCount: externalSet.size,
  };

  return {
    summary,
    edgeDirection: graph.edgeDirection,
    nodes: graph.nodes,
    dependencies: graph.edges,
    adjacencyList: graph.adjacencyList,
    reverseAdjacencyList: graph.reverseAdjacencyList,
    parsingErrors,
    unresolvedDependencies,
    externalDependencies: Array.from(externalSet).sort(),
    fileMetadata,
  };
}

module.exports = {
  analyzeProjectDirectory,
};
