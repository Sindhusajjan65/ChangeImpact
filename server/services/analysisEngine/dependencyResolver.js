const path = require('path');

// Ordered list of extensions checked when an import omits its extension
const RESOLVABLE_EXTENSIONS = ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs'];

// TypeScript projects often write `.js` in imports that map to `.ts` / `.tsx` source files
const JS_TO_TS_FALLBACK = {
  '.js': ['.ts', '.tsx'],
  '.jsx': ['.tsx', '.ts'],
  '.mjs': ['.mts', '.ts'],
  '.cjs': ['.cts', '.ts'],
};

/**
 * Normalizes any path string to forward slashes without leading "./".
 */
function normalizePosixPath(filePath) {
  return filePath.replace(/\\/g, '/').replace(/^\.\//, '');
}

/**
 * Returns true if the import specifier is a relative local path (starts with ./ or ../).
 * Non-relative imports like "express", "react", or "fs" are treated as external packages.
 */
function isRelativeImport(specifier) {
  return typeof specifier === 'string' && (specifier.startsWith('./') || specifier.startsWith('../'));
}

/**
 * Resolves an import/require specifier relative to the file that contains it.
 *
 * Example:
 *   importerFile: "src/controllers/userController.js"
 *   specifier:    "../services/authService"
 *   knownFiles:   Set(["src/services/authService.js", ...])
 *   -> { status: "resolved", resolvedPath: "src/services/authService.js" }
 */
function resolveImportPath(importerFile, specifier, knownFilesSet) {
  if (!isRelativeImport(specifier)) {
    return {
      status: 'external',
      resolvedPath: null,
    };
  }

  // Strip optional query/hash suffixes (e.g. "./styles.css?raw")
  const cleanSpecifier = specifier.split(/[?#]/)[0];
  const normalizedImporter = normalizePosixPath(importerFile);
  const importerDir = path.posix.dirname(normalizedImporter);

  // Join directory + relative specifier and collapse ".." / "." segments
  const joined = path.posix.normalize(path.posix.join(importerDir, cleanSpecifier));
  const candidateBase = normalizePosixPath(joined);

  // Prevent resolving paths outside the project root (e.g. "../../outside.js")
  if (candidateBase.startsWith('..') || candidateBase.startsWith('/')) {
    return {
      status: 'unresolved',
      resolvedPath: null,
    };
  }

  // 1. Exact file match (e.g. "../services/authService.js")
  if (knownFilesSet.has(candidateBase)) {
    return {
      status: 'resolved',
      resolvedPath: candidateBase,
    };
  }

  // 2. If import ended with .js/.jsx, try matching TypeScript source equivalents
  const ext = path.posix.extname(candidateBase).toLowerCase();
  if (JS_TO_TS_FALLBACK[ext]) {
    const withoutExt = candidateBase.slice(0, -ext.length);
    for (const tsExt of JS_TO_TS_FALLBACK[ext]) {
      const tsCandidate = `${withoutExt}${tsExt}`;
      if (knownFilesSet.has(tsCandidate)) {
        return {
          status: 'resolved',
          resolvedPath: tsCandidate,
        };
      }
    }
  }

  // 3. Extensionless import (e.g. "../services/authService")
  for (const tryExt of RESOLVABLE_EXTENSIONS) {
    const withExt = `${candidateBase}${tryExt}`;
    if (knownFilesSet.has(withExt)) {
      return {
        status: 'resolved',
        resolvedPath: withExt,
      };
    }
  }

  // 4. Directory import pointing to an index file (e.g. "../services" -> "../services/index.js")
  for (const tryExt of RESOLVABLE_EXTENSIONS) {
    const indexCandidate = path.posix.join(candidateBase, `index${tryExt}`);
    if (knownFilesSet.has(indexCandidate)) {
      return {
        status: 'resolved',
        resolvedPath: indexCandidate,
      };
    }
  }

  return {
    status: 'unresolved',
    resolvedPath: null,
  };
}

module.exports = {
  RESOLVABLE_EXTENSIONS,
  normalizePosixPath,
  isRelativeImport,
  resolveImportPath,
};
