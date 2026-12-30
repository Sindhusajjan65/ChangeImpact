const path = require('path');

/**
 * Generates rule-based suggested testing areas from the changed file,
 * its file type, dependency paths, and affected dependent files.
 *
 * NOTE: These are suggested checks for a developer to perform — NOT
 * verified or automatically executed test cases.
 */
function generateTestingRecommendations(impactResult) {
  const {
    changedFile,
    directDependents = [],
    indirectDependents = [],
    affectedFiles = [],
    hasCircularDependency = false,
  } = impactResult;

  const suggestions = new Set();
  const allRelevantPaths = [changedFile, ...directDependents, ...indirectDependents]
    .map((p) => p.toLowerCase());

  const combinedText = allRelevantPaths.join(' ');
  const ext = path.extname(changedFile).toLowerCase();

  // Always start with direct unit/smoke suggestion for the changed file
  suggestions.add(
    `Suggested check: Verify exports, return types, and edge cases in ${changedFile}.`
  );

  // Domain & architectural keyword rules
  if (/(auth|login|register|jwt|token|password|session)/.test(combinedText)) {
    suggestions.add(
      'Suggested check: Test login, registration, and invalid-credential flows.'
    );
    suggestions.add(
      'Suggested check: Verify authentication token validation and unauthorized (401) responses.'
    );
  }

  if (combinedText.includes('middleware')) {
    suggestions.add(
      'Suggested check: Test affected middleware for both valid pass-through and rejected requests.'
    );
  }

  if (combinedText.includes('controller')) {
    suggestions.add(
      'Suggested check: Verify affected controller validation, status codes, and JSON response shapes.'
    );
  }

  if (/(route|router|endpoint)/.test(combinedText)) {
    suggestions.add(
      'Suggested check: Test API responses and access controls for all affected routes.'
    );
  }

  if (/(model|schema|database|\bdb\b|mongoose|mongo)/.test(combinedText)) {
    suggestions.add(
      'Suggested check: Verify database reads/writes, schema constraints, and missing-record handling.'
    );
  }

  if (combinedText.includes('service')) {
    suggestions.add(
      'Suggested check: Test core service functions and confirm all calling modules handle updated outputs.'
    );
  }

  if (/(util|helper|config|constant)/.test(combinedText)) {
    suggestions.add(
      'Suggested check: Run regression checks across all modules importing this shared helper or configuration.'
    );
  }

  if (ext === '.jsx' || ext === '.tsx' || /(component|page|context|hook)/.test(changedFile.toLowerCase())) {
    suggestions.add(
      'Suggested check: Verify UI rendering, loading/error states, and user interactions for affected views.'
    );
  }

  if (ext === '.ts' || ext === '.tsx') {
    suggestions.add(
      'Suggested check: Run TypeScript type-checking to ensure dependent files match any changed interfaces or types.'
    );
  }

  // Dependency-path driven recommendations
  if (directDependents.length > 0) {
    const sampleDirect = directDependents.slice(0, 5).join(', ');
    suggestions.add(
      `Suggested check: Review and test direct dependents (${sampleDirect}${directDependents.length > 5 ? ', ...' : ''}).`
    );
  }

  if (indirectDependents.length > 0) {
    const deepest = affectedFiles
      .filter((f) => f.impactType === 'indirect')
      .sort((a, b) => b.depth - a.depth)[0];

    if (deepest) {
      suggestions.add(
        `Suggested check: Trace and test indirect ripple path: ${deepest.path.join(' → ')}.`
      );
    }
  }

  if (hasCircularDependency) {
    suggestions.add(
      'Suggested check: Carefully test circularly dependent modules together to verify there are no initialization or recursion issues.'
    );
  }

  if (directDependents.length === 0) {
    suggestions.add(
      'Suggested check: No static dependents were found, so focus on isolated tests and check manually for dynamic imports or runtime references.'
    );
  }

  return Array.from(suggestions);
}

module.exports = {
  generateTestingRecommendations,
};
