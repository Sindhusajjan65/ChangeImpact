import { useMemo } from 'react';
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

function getShortName(filePath) {
  const parts = filePath.split('/');
  return parts[parts.length - 1] || filePath;
}

/**
 * Computes a readable layered left-to-right layout for any directed graph.
 * - Nodes with no incoming dependencies start in Column 0 (e.g., services/utils).
 * - Nodes that depend on them move to later columns (controllers -> routes -> app).
 * - Circular nodes are handled safely without infinite loops.
 */
function computeLayeredLayout(nodes, edges) {
  const inDegree = {};
  const outgoing = {};

  for (const node of nodes) {
    inDegree[node] = 0;
    outgoing[node] = [];
  }

  for (const edge of edges) {
    if (inDegree[edge.targetFile] !== undefined) {
      inDegree[edge.targetFile] += 1;
    }
    if (outgoing[edge.sourceFile]) {
      outgoing[edge.sourceFile].push(edge.targetFile);
    }
  }

  const level = {};
  const queue = [];

  for (const node of nodes) {
    if (inDegree[node] === 0) {
      level[node] = 0;
      queue.push(node);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const current = queue[head++];
    for (const next of outgoing[current] || []) {
      const candidate = (level[current] || 0) + 1;
      if (level[next] === undefined) {
        level[next] = candidate;
      }
      inDegree[next] -= 1;
      if (inDegree[next] === 0) {
        queue.push(next);
      }
    }
  }

  // Place any nodes participating in a cycle safely in column 0 or maxLevel
  let maxAssigned = 0;
  for (const node of nodes) {
    if (level[node] !== undefined && level[node] > maxAssigned) {
      maxAssigned = level[node];
    }
  }
  for (const node of nodes) {
    if (level[node] === undefined) {
      level[node] = maxAssigned === 0 ? 0 : 1;
    }
  }

  const columns = {};
  for (const node of nodes) {
    const col = level[node];
    if (!columns[col]) columns[col] = [];
    columns[col].push(node);
  }

  const positions = {};
  const colGap = 270;
  const rowGap = 96;

  Object.keys(columns)
    .map(Number)
    .sort((a, b) => a - b)
    .forEach((col) => {
      columns[col].sort();
      columns[col].forEach((node, rowIdx) => {
        positions[node] = {
          x: col * colGap + 40,
          y: rowIdx * rowGap + 40,
        };
      });
    });

  return positions;
}

/**
 * Computes direct and indirect dependents of a selected node client-side
 * purely for visual highlighting inside the interactive graph.
 * (Official impact reports are computed and stored on the backend API.)
 */
export function getVisualImpactSets(selectedFile, adjacencyList = {}) {
  const directSet = new Set();
  const indirectSet = new Set();

  if (!selectedFile) {
    return { directSet, indirectSet };
  }

  const visited = new Set([selectedFile]);
  const queue = [{ file: selectedFile, depth: 0 }];
  let head = 0;

  while (head < queue.length) {
    const current = queue[head++];
    for (const next of adjacencyList[current.file] || []) {
      if (visited.has(next)) continue;
      visited.add(next);

      const depth = current.depth + 1;
      if (depth === 1) {
        directSet.add(next);
      } else {
        indirectSet.add(next);
      }
      queue.push({ file: next, depth });
    }
  }

  return { directSet, indirectSet };
}

function DependencyGraph({
  nodes = [],
  dependencies = [],
  selectedFile = '',
  directDependents = null,
  indirectDependents = null,
  adjacencyList = {},
  onSelectNode,
  height = 480,
}) {
  const { flowNodes, flowEdges } = useMemo(() => {
    const positions = computeLayeredLayout(nodes, dependencies);

    // Use backend-supplied sets if provided, otherwise derive visually from adjacencyList
    let directSet;
    let indirectSet;
    if (directDependents || indirectDependents) {
      directSet = new Set(directDependents || []);
      indirectSet = new Set(indirectDependents || []);
    } else {
      const derived = getVisualImpactSets(selectedFile, adjacencyList);
      directSet = derived.directSet;
      indirectSet = derived.indirectSet;
    }

    const builtNodes = nodes.map((filePath) => {
      const isSelected = filePath === selectedFile;
      const isDirect = directSet.has(filePath);
      const isIndirect = indirectSet.has(filePath);

      let bg = '#1e293b';
      let border = '#475569';
      let roleLabel = '';

      if (isSelected) {
        bg = '#312e81';
        border = '#818cf8';
        roleLabel = 'SELECTED';
      } else if (isDirect) {
        bg = '#7f1d1d';
        border = '#ef4444';
        roleLabel = 'DIRECT';
      } else if (isIndirect) {
        bg = '#78350f';
        border = '#f59e0b';
        roleLabel = 'INDIRECT';
      }

      return {
        id: filePath,
        position: positions[filePath] || { x: 40, y: 40 },
        data: {
          label: (
            <div className="graph-node-inner" title={filePath}>
              {roleLabel && <span className="graph-node-tag">{roleLabel}</span>}
              <div className="graph-node-name">{getShortName(filePath)}</div>
              <div className="graph-node-path">{filePath}</div>
            </div>
          ),
        },
        style: {
          background: bg,
          color: '#f8fafc',
          border: `2px solid ${border}`,
          borderRadius: 10,
          padding: 0,
          width: 205,
          boxShadow: isSelected
            ? '0 0 0 3px rgba(129, 140, 248, 0.35)'
            : '0 4px 12px rgba(0, 0, 0, 0.35)',
        },
      };
    });

    const builtEdges = dependencies.map((dep, idx) => {
      const involvesSelected =
        selectedFile &&
        (dep.sourceFile === selectedFile ||
          directSet.has(dep.sourceFile) ||
          indirectSet.has(dep.sourceFile)) &&
        (directSet.has(dep.targetFile) || indirectSet.has(dep.targetFile));

      const isDirectEdge = dep.sourceFile === selectedFile && directSet.has(dep.targetFile);

      let stroke = '#64748b';
      if (isDirectEdge) stroke = '#ef4444';
      else if (involvesSelected) stroke = '#f59e0b';

      return {
        id: `${dep.sourceFile}->${dep.targetFile}-${idx}`,
        source: dep.sourceFile,
        target: dep.targetFile,
        animated: Boolean(involvesSelected),
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
        },
        style: {
          stroke,
          strokeWidth: involvesSelected ? 2.5 : 1.5,
        },
      };
    });

    return { flowNodes: builtNodes, flowEdges: builtEdges };
  }, [nodes, dependencies, selectedFile, directDependents, indirectDependents, adjacencyList]);

  if (!nodes || nodes.length === 0) {
    return (
      <div className="empty-state">
        <h3>No source files to visualize</h3>
        <p className="muted">
          Upload a JavaScript or TypeScript project and run analysis to render its dependency graph.
        </p>
      </div>
    );
  }

  return (
    <div className="graph-wrapper">
      <div className="graph-legend">
        <span className="legend-item">
          <span className="legend-dot dot-selected" /> Selected / Changed
        </span>
        <span className="legend-item">
          <span className="legend-dot dot-direct" /> Direct Dependent
        </span>
        <span className="legend-item">
          <span className="legend-dot dot-indirect" /> Indirect Dependent
        </span>
        <span className="legend-item">
          <span className="legend-dot dot-unaffected" /> Unaffected
        </span>
        <span className="legend-direction">
          Edge direction: <code>imported → dependent</code>
        </span>
      </div>

      {dependencies.length === 0 && (
        <div className="alert alert-info">
          No internal dependency relationships were detected between these source files.
          All nodes are shown below so you can still inspect them.
        </div>
      )}

      <div className="graph-canvas" style={{ height }}>
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          onNodeClick={(_event, node) => {
            if (onSelectNode) onSelectNode(node.id);
          }}
          minZoom={0.2}
          maxZoom={2}
        >
          <Background color="#334155" gap={20} />
          <Controls />
          <MiniMap
            nodeColor={(n) => n.style?.border?.split(' ').pop() || '#475569'}
            maskColor="rgba(11, 17, 32, 0.75)"
            style={{ background: '#0f172a' }}
          />
        </ReactFlow>
      </div>
    </div>
  );
}

export default DependencyGraph;
