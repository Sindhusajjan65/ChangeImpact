import { useState } from 'react';

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function TreeNode({ node, depth = 0 }) {
  const [expanded, setExpanded] = useState(depth < 2);

  if (node.type === 'directory') {
    return (
      <div className="tree-node">
        <button
          type="button"
          className="tree-folder"
          style={{ paddingLeft: `${depth * 18 + 8}px` }}
          onClick={() => setExpanded((prev) => !prev)}
        >
          <span className="tree-caret">{expanded ? '▾' : '▸'}</span>
          <span className="tree-icon" aria-hidden="true">📁</span>
          <span className="tree-name">{node.name}</span>
          <span className="tree-count">{node.children?.length || 0}</span>
        </button>

        {expanded && node.children?.length > 0 && (
          <div className="tree-children">
            {node.children.map((child) => (
              <TreeNode key={child.path} node={child} depth={depth + 1} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="tree-file"
      style={{ paddingLeft: `${depth * 18 + 26}px` }}
      title={node.path}
    >
      <span className="tree-icon" aria-hidden="true">📄</span>
      <span className="tree-name">{node.name}</span>
      {node.isSupported && (
        <span className="tree-badge" title="Supported for JS/TS dependency analysis">
          {node.extension.replace('.', '').toUpperCase()}
        </span>
      )}
      <span className="tree-size">{formatBytes(node.sizeBytes || 0)}</span>
    </div>
  );
}

/**
 * Interactive collapsible folder and file tree viewer.
 */
function FileTree({ tree = [] }) {
  if (!tree || tree.length === 0) {
    return (
      <div className="empty-inline">
        No files found in this project directory.
      </div>
    );
  }

  return (
    <div className="file-tree" role="tree">
      {tree.map((node) => (
        <TreeNode key={node.path} node={node} depth={0} />
      ))}
    </div>
  );
}

export default FileTree;
