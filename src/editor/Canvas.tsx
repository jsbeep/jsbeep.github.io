import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ViewportPortal,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type NodeProps,
} from '@xyflow/react';
import { useCallback, useMemo, useState } from 'react';
import { canConnect } from '../core/dag';
import { assignLanes } from '../core/lanes';
import { DEFAULT_LANG, type ContentModel, type NodeKind } from '../core/model';
import { currentMonth, formatPeriod } from '../core/month';
import { MONTH_W, ROW_H, makeAxis, type Axis } from './geometry';
import { connect, disconnect, setLane, type Update } from './ops';
import type { Selection } from './selection';

type ProjectData = { title: string; label: string; width: number; kind: NodeKind; featured: boolean; unfinished: boolean };
type ProjectNode = Node<ProjectData, 'project'>;
/** React Flow가 따로 들고 있어야 하는 것만 — 크기 측정값, 끄는 중 세로 위치 */
type Overlay = Record<string, { measured?: { width: number; height: number }; dragY?: number }>;

type Props = {
  model: ContentModel;
  selection: Selection;
  onSelect(sel: Selection): void;
  update: Update;
};

const edgeId = (from: string, to: string) => `${from}→${to}`;

/**
 * 가로 = 시간 (시작 달로 고정), 세로 = 줄 (끌어서 바꿈).
 * 노드·緣은 매번 모델에서 새로 계산하고, 모든 변경은 ops로 모델에 — React Flow 상태와 모델이 따로 놀지 않게.
 */
export function Canvas({ model, selection, onSelect, update }: Props) {
  const [overlay, setOverlay] = useState<Overlay>({});
  const now = currentMonth();
  const { nodes: graphNodes, edges: graphEdges } = model.graph;

  const axis = useMemo(() => makeAxis(graphNodes, now), [graphNodes, now]);
  const lanes = useMemo(
    () =>
      assignLanes(
        graphNodes.map((n) => ({ id: n.id, ...n.period, lane: n.lane })),
        { now, minSpan: axis.minSpan, gap: 1 },
      ),
    [graphNodes, now, axis.minSpan],
  );
  const laneCount = Math.max(0, ...lanes.values()) + 1;

  const nodes = useMemo<ProjectNode[]>(
    () =>
      graphNodes.map((n) => {
        const o = overlay[n.id];
        return {
          id: n.id,
          type: 'project',
          position: { x: axis.x(n.period.from), y: o?.dragY ?? (lanes.get(n.id) ?? 0) * ROW_H },
          measured: o?.measured,
          selected: selection?.kind === 'node' && selection.id === n.id,
          data: {
            title: model.texts[DEFAULT_LANG][n.id]?.title || n.id,
            label: formatPeriod(n.period, '흐르는 중'),
            width: axis.width(n.period),
            kind: n.kind ?? 'project',
            featured: !!n.featured,
            unfinished: !!n.unfinished,
          },
        };
      }),
    [graphNodes, model.texts, overlay, axis, lanes, selection],
  );

  const edges = useMemo<Edge[]>(
    () =>
      graphEdges.map((e) => ({
        id: edgeId(e.from, e.to),
        source: e.from,
        target: e.to,
        selected: selection?.kind === 'edge' && selection.from === e.from && selection.to === e.to,
        markerEnd: { type: MarkerType.ArrowClosed },
        // 파생은 점선
        style: e.kind === 'spawn' ? { strokeDasharray: '6 4' } : undefined,
      })),
    [graphEdges, selection],
  );
  const edgeById = useMemo(() => new Map(graphEdges.map((e) => [edgeId(e.from, e.to), e])), [graphEdges]);

  const onNodesChange = useCallback((changes: NodeChange<ProjectNode>[]) => {
    setOverlay((prev) => {
      let next = prev;
      for (const c of changes) {
        if (c.type === 'dimensions' && c.dimensions) {
          next = { ...next, [c.id]: { ...next[c.id], measured: c.dimensions } };
        } else if (c.type === 'position' && c.dragging && c.position) {
          next = { ...next, [c.id]: { ...next[c.id], dragY: c.position.y } };
        }
      }
      return next;
    });
  }, []);

  const onNodeDragStop = useCallback(
    (_: unknown, node: ProjectNode) => {
      setOverlay((prev) => ({ ...prev, [node.id]: { ...prev[node.id], dragY: undefined } }));
      update((m) => setLane(m, node.id, Math.max(0, Math.round(node.position.y / ROW_H))));
    },
    [update],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      const removed = changes.flatMap((c) => {
        const e = c.type === 'remove' ? edgeById.get(c.id) : undefined;
        return e ? [e] : [];
      });
      if (removed.length) update((m) => removed.reduce((acc, e) => disconnect(acc, e.from, e.to), m));
    },
    [edgeById, update],
  );

  return (
    <div className="editor-canvas h-full min-h-0">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStop={onNodeDragStop}
        onConnect={(c) => update((m) => connect(m, c.source, c.target))}
        isValidConnection={(c) => canConnect(graphEdges, c.source, c.target)}
        onNodeClick={(_, n) => onSelect({ kind: 'node', id: n.id })}
        onEdgeClick={(_, e) => onSelect({ kind: 'edge', from: e.source, to: e.target })}
        onPaneClick={() => onSelect(null)}
        // 키보드로는 緣만 끊긴다. 노드 지우기는 패널 버튼으로만 (실수 방지)
        onBeforeDelete={async ({ edges: doomed }) => ({ nodes: [], edges: doomed })}
        deleteKeyCode={['Backspace', 'Delete']}
        selectionOnDrag={false}
        multiSelectionKeyCode={null}
        fitView
        minZoom={0.2}
      >
        <Background variant={BackgroundVariant.Dots} gap={[MONTH_W, ROW_H / 2]} />
        <Controls showInteractive={false} />
        <TimeGuides axis={axis} rows={laneCount} />
      </ReactFlow>
    </div>
  );
}

function ProjectNodeView({ data, selected }: NodeProps<ProjectNode>) {
  return (
    <div
      style={{ width: data.width }}
      className={`rounded-[3px] bg-paper px-3 py-1.5 ${data.kind === 'region' ? 'border-[3px] border-double' : 'border'} ${data.kind === 'activity' ? 'border-dashed' : ''} ${data.unfinished ? 'border-dotted opacity-60' : ''} ${
        selected ? 'border-seal ring-1 ring-seal' : data.featured ? 'border-ink/70' : 'border-ink/30'
      }`}
    >
      <Handle type="target" position={Position.Left} />
      <div className={`truncate font-serif text-[13px] ${data.kind === 'project' ? 'text-ink' : 'text-moss'}`}>
        {data.featured && <span className="mr-1 text-seal">★</span>}
        {data.title}
      </div>
      <div className="text-[11px] text-ink-faint">{data.label}</div>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

const NODE_TYPES = { project: ProjectNodeView };

/** 연도 세로줄 + 오늘 (캔버스 좌표로 그려서 같이 움직임) */
function TimeGuides({ axis, rows }: { axis: Axis; rows: number }) {
  const height = (rows + 1) * ROW_H;
  return (
    <ViewportPortal>
      {axis.years.map((year) => (
        <div
          key={year}
          className="pointer-events-none absolute top-0 left-0"
          style={{ transform: `translate(${axis.x(`${year}-01`)}px, -40px)` }}
        >
          <span className="block pl-1 font-serif text-xs text-ink-faint">{year}</span>
          <div className="border-l border-dashed border-ink/20" style={{ height }} />
        </div>
      ))}
      <div
        className="pointer-events-none absolute top-0 left-0 border-l border-seal/60"
        style={{ transform: `translate(${axis.nowX}px, -20px)`, height }}
      />
    </ViewportPortal>
  );
}
