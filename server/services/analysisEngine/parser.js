const path = require('path');
const { parse } = require('@babel/parser');

/**
 * Chooses the right Babel parser plugins based on file extension.
 * Note: Pure `.ts` files must NOT enable `jsx` because TypeScript angle-bracket
 * type assertions (`<Type>value`) conflict with JSX syntax.
 */
function getParserPlugins(filePath) {
  const ext = path.extname(filePath).toLowerCase();

  if (ext === '.tsx') {
    return ['typescript', 'jsx'];
  }
  if (ext === '.ts') {
    return ['typescript'];
  }
  // .js, .jsx, .mjs, .cjs
  return ['jsx'];
}

/**
 * Simple recursive AST walker (depth-first) so we don't need extra heavy
 * traversal packages. Visits every AST object node and calls `visitor(node)`.
 */
function walkAst(node, visitor) {
  if (!node || typeof node !== 'object') {
    return;
  }

  if (typeof node.type === 'string') {
    visitor(node);
  }

  for (const key of Object.keys(node)) {
    // Skip location metadata to keep traversal fast
    if (key === 'loc' || key === 'start' || key === 'end' || key === 'comments') {
      continue;
    }

    const child = node[key];
    if (Array.isArray(child)) {
      for (const item of child) {
        if (item && typeof item === 'object') {
          walkAst(item, visitor);
        }
      }
    } else if (child && typeof child === 'object' && typeof child.type === 'string') {
      walkAst(child, visitor);
    }
  }
}

/**
 * Extracts imported specifier names and kind from an ES ImportDeclaration node.
 */
function classifyImportSpecifiers(specifiers = []) {
  if (specifiers.length === 0) {
    return { importKind: 'side-effect', names: [] };
  }

  let hasDefault = false;
  let hasNamed = false;
  let hasNamespace = false;
  const names = [];

  for (const spec of specifiers) {
    if (spec.type === 'ImportDefaultSpecifier') {
      hasDefault = true;
      names.push(spec.local?.name || 'default');
    } else if (spec.type === 'ImportSpecifier') {
      hasNamed = true;
      const importedName =
        spec.imported?.name || spec.imported?.value || spec.local?.name || '';
      if (importedName) names.push(importedName);
    } else if (spec.type === 'ImportNamespaceSpecifier') {
      hasNamespace = true;
      names.push(`* as ${spec.local?.name || 'ns'}`);
    }
  }

  const kindsCount = [hasDefault, hasNamed, hasNamespace].filter(Boolean).length;
  let importKind = 'named';
  if (kindsCount > 1) {
    importKind = 'mixed';
  } else if (hasDefault) {
    importKind = 'default';
  } else if (hasNamespace) {
    importKind = 'namespace';
  }

  return { importKind, names };
}

/**
 * Extracts declared identifier names from an export declaration's inner node.
 */
function extractExportedNames(declaration) {
  if (!declaration) return [];

  if (declaration.id && declaration.id.name) {
    return [declaration.id.name];
  }

  if (declaration.type === 'VariableDeclaration' && Array.isArray(declaration.declarations)) {
    const names = [];
    for (const declarator of declaration.declarations) {
      if (declarator.id?.type === 'Identifier') {
        names.push(declarator.id.name);
      } else if (declarator.id?.type === 'ObjectPattern') {
        for (const prop of declarator.id.properties || []) {
          if (prop.value?.name) names.push(prop.value.name);
        }
      }
    }
    return names;
  }

  return [];
}

/**
 * Parses a JavaScript or TypeScript source file using @babel/parser and extracts:
 * - Static ES module imports (named, default, namespace, side-effect, type-only)
 * - ES module re-exports (`export { x } from './y'`, `export * from './y'`)
 * - CommonJS `require('...')` calls
 * - Static dynamic `import('...')` calls with string literal arguments
 * - Exported names (ES exports and CommonJS `module.exports` / `exports.x`)
 *
 * Never throws: if a file has invalid syntax, returns `{ ok: false, error }`.
 */
function parseSourceFile(sourceCode, filePath) {
  const imports = [];
  const exportsList = [];

  let ast;
  try {
    ast = parse(sourceCode, {
      sourceType: 'unambiguous',
      plugins: getParserPlugins(filePath),
    });
  } catch (err) {
    return {
      ok: false,
      filePath,
      imports: [],
      exports: [],
      error: {
        filePath,
        message: err.message || 'Syntax error while parsing file.',
        line: err.loc?.line || null,
        column: err.loc?.column || null,
      },
    };
  }

  walkAst(ast.program, (node) => {
    // 1. ES module imports: import x from './a'; import { b } from './b';
    if (node.type === 'ImportDeclaration' && node.source?.value) {
      const { importKind, names } = classifyImportSpecifiers(node.specifiers);
      const isTypeOnly = node.importKind === 'type';

      imports.push({
        source: node.source.value,
        dependencyType: isTypeOnly ? 'es-type-import' : 'es-import',
        importKind,
        specifiers: names,
        line: node.loc?.start?.line || null,
      });
      return;
    }

    // 2. ES named exports & re-exports: export function foo() {} / export { a } from './a'
    if (node.type === 'ExportNamedDeclaration') {
      if (node.source?.value) {
        imports.push({
          source: node.source.value,
          dependencyType: 'es-reexport',
          importKind: 'named',
          specifiers: (node.specifiers || []).map((s) => s.exported?.name || s.local?.name || '').filter(Boolean),
          line: node.loc?.start?.line || null,
        });
      }

      const names = extractExportedNames(node.declaration);
      for (const name of names) {
        exportsList.push(name);
      }
      for (const spec of node.specifiers || []) {
        const exportedName = spec.exported?.name || spec.exported?.value;
        if (exportedName) exportsList.push(exportedName);
      }
      return;
    }

    // 3. ES export all: export * from './utils'
    if (node.type === 'ExportAllDeclaration' && node.source?.value) {
      imports.push({
        source: node.source.value,
        dependencyType: 'es-reexport',
        importKind: 'namespace',
        specifiers: ['*'],
        line: node.loc?.start?.line || null,
      });
      exportsList.push('*');
      return;
    }

    // 4. ES default export: export default foo
    if (node.type === 'ExportDefaultDeclaration') {
      exportsList.push('default');
      return;
    }

    // 5. CommonJS require('...') and static dynamic import('...')
    if (node.type === 'CallExpression' && node.arguments?.length >= 1) {
      const firstArg = node.arguments[0];
      const isStringLiteral =
        firstArg.type === 'StringLiteral' ||
        (firstArg.type === 'TemplateLiteral' && firstArg.expressions.length === 0);

      if (!isStringLiteral) return;

      const literalValue =
        firstArg.type === 'StringLiteral'
          ? firstArg.value
          : firstArg.quasis?.[0]?.value?.cooked || '';

      if (!literalValue) return;

      if (node.callee?.type === 'Identifier' && node.callee.name === 'require') {
        imports.push({
          source: literalValue,
          dependencyType: 'commonjs-require',
          importKind: 'commonjs',
          specifiers: [],
          line: node.loc?.start?.line || null,
        });
      } else if (node.callee?.type === 'Import') {
        imports.push({
          source: literalValue,
          dependencyType: 'dynamic-import',
          importKind: 'dynamic',
          specifiers: [],
          line: node.loc?.start?.line || null,
        });
      }
      return;
    }

    // 6. CommonJS exports detection: module.exports = ... / exports.foo = ...
    if (node.type === 'AssignmentExpression' && node.left?.type === 'MemberExpression') {
      const obj = node.left.object;
      const prop = node.left.property;
      if (obj?.type === 'Identifier' && obj.name === 'module' && prop?.name === 'exports') {
        exportsList.push('default');
      } else if (obj?.type === 'Identifier' && obj.name === 'exports' && prop?.name) {
        exportsList.push(prop.name);
      }
    }
  });

  // Deduplicate exported symbol names
  const uniqueExports = Array.from(new Set(exportsList));

  return {
    ok: true,
    filePath,
    imports,
    exports: uniqueExports,
    error: null,
  };
}

module.exports = {
  parseSourceFile,
  getParserPlugins,
};
