import {
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type EdgeChange,
  type Node,
  type NodeChange,
  type NodeProps,
} from '@xyflow/react';
import { useCallback, useMemo, useState } from 'react';
import { canConnect } from '../core/dag';
import type { Layout } from '../core/layout';
import { DEFAULT_LANG, type ContentModel } from '../core/model';
import { currentMonth } from '../core/month';
import type { Site } from '../core/site';
import { landBoxes, mapLayout } from '../app/map/mapLayout';
import { CHIP, NodeChip, chipKind, type ChipKind } from '../app/map/NodeChip';
import { StackRow } from '../app/map/StackChip';
import { connect, disconnect, setLane, type Update } from './ops';
import type { Selection } from './selection';

/**
 * 에디터 캔버스 = **배포 지도와 같은 배치** (app/map/mapLayout → core/layoutMap). 칩·기술 줄·구역 땅도 지도 그림 그대로.
 * 세로로 끌어 놓으면 그 줄에 고정(lane) — 배포 화면에서도 그 자리. 고정을 풀면 다시 자동 (노드 패널).
 * 가로는 시작 달이라 못 움직인다. 緣은 칩 오른쪽 점 → 다른 칩 왼쪽 점.
 * 구역은 이름표가 손잡이(고르기·緣 잇기). 품는 緣은 지도처럼 선이 없고, 구역이나 품긴 노드를 고르면 그때만 보인다.
 * (12-04: 시간 비례 축 + 단순 줄 배정이던 캔버스를 갈아엎음 — 에디터와 배포 화면 배치가 달라서)
 */

type ChipData = { kind: ChipKind; label: string; width: number; period: number; open: boolean; stacks: string[]; pinned: boolean; polished: boolean };
type TagData = { title: string; polished: boolean };
type LandData = { w: number; h: number; inner: boolean };
type GuideData = { layout: Layout; top: number; rows: number; rowH: number; now: string };
type CanvasNode = Node<ChipData, 'chip'> | Node<TagData, 'tag'> | Node<LandData, 'land'> | Node<GuideData, 'guides'>;

type Props = {
  model: ContentModel;
  /** 빌드 결과 — 배포 화면이 받는 것과 같다 */
  site: Site;
  selection: Selection;
  onSelect(sel: Selection): void;
  update: Update;
  /** 임시: 손 다 본 노드 — 초록 ✓ (usePolished) */
  polished: ReadonlySet<string>;
};

/** 끌어 놓을 수 있게 위아래로 더 그려 두는 빈 줄 */
const SPARE_ROWS = 3;
/** 구역 이름표: 땅 왼쪽 위에서 */
const TAG = { dx: 14, dy: 3, height: 18 };

const edgeId = (from: string, to: string) => `${from}→${to}`;

export function Canvas({ model, site, selection, onSelect, update, polished }: Props) {
  /** 끄는 중인 칩의 세로 위치 (놓으면 줄로 바꿔 모델에) */
  const [dragY, setDragY] = useState<Record<string, number>>({});
  const now = currentMonth();
  const map = useMemo(() => mapLayout(site, DEFAULT_LANG, true, now), [site, now]);
  const { layout, rowH, drawn, stacks } = map;
  const Y = useCallback((lane: number) => lane * rowH, [rowH]);
  const graphEdges = model.graph.edges;

  const nodes = useMemo<CanvasNode[]>(() => {
    const byId = new Map(site.nodes.map((n) => [n.id, n]));
    const pinned = new Set(model.graph.nodes.filter((n) => n.lane !== undefined).map((n) => n.id));
    const isSelected = (id: string) => selection?.kind === 'node' && selection.id === id;
    const lands = landBoxes(map, (x) => x, Y);
    const top = layout.laneTop - SPARE_ROWS;
    const still = { draggable: false, selectable: false, connectable: false, focusable: false } as const;
    return [
      {
        id: '__guides',
        type: 'guides',
        position: { x: 0, y: Y(top) - rowH / 2 },
        zIndex: -2,
        style: { pointerEvents: 'none' },
        data: { layout, top, rows: layout.laneBottom - top + SPARE_ROWS + 1, rowH, now },
        ...still,
      },
      ...lands.map(
        (l): CanvasNode => ({
          id: `__land:${l.id}`,
          type: 'land',
          position: { x: l.x, y: l.y },
          zIndex: -1,
          style: { pointerEvents: 'none' },
          data: { w: l.w, h: l.h, inner: l.inner },
          ...still,
        }),
      ),
      ...lands.map(
        (l): CanvasNode => ({
          id: l.id,
          type: 'tag',
          position: { x: l.x + TAG.dx, y: l.y + TAG.dy },
          draggable: false,
          selected: isSelected(l.id),
          data: { title: byId.get(l.id)?.text[DEFAULT_LANG].title ?? l.id, polished: polished.has(l.id) },
        }),
      ),
      ...layout.nodes.map((p): CanvasNode => {
        const n = byId.get(p.id)!;
        const chip = drawn.get(p.id)!;
        return {
          id: p.id,
          type: 'chip',
          position: { x: p.x, y: dragY[p.id] ?? Y(p.lane) - CHIP.height / 2 },
          selected: isSelected(p.id),
          data: {
            kind: chipKind(n),
            label: chip.label,
            width: chip.width,
            period: p.xEnd - p.x,
            open: n.period.to === undefined,
            stacks: stacks.get(p.id) ?? [],
            pinned: pinned.has(p.id),
            polished: polished.has(p.id),
          },
        };
      }),
    ];
  }, [site, model.graph.nodes, map, layout, drawn, stacks, rowH, Y, dragY, selection, now, polished]);

  const edges = useMemo<Edge[]>(() => {
    const regions = new Set(site.nodes.filter((n) => n.kind === 'region').map((n) => n.id));
    const picked = selection?.kind === 'node' ? selection.id : null;
    return graphEdges.map((e) => {
      const contain = regions.has(e.from);
      return {
        id: edgeId(e.from, e.to),
        source: e.from,
        target: e.to,
        selected: selection?.kind === 'edge' && selection.from === e.from && selection.to === e.to,
        // 품는 緣은 지도처럼 감추고, 구역이나 품긴 노드를 골랐을 때만
        hidden: contain && picked !== e.from && picked !== e.to,
        markerEnd: { type: MarkerType.ArrowClosed },
        style: e.kind === 'spawn' || contain ? { strokeDasharray: '6 4' } : undefined,
      };
    });
  }, [graphEdges, site, selection]);
  const edgeById = useMemo(() => new Map(graphEdges.map((e) => [edgeId(e.from, e.to), e])), [graphEdges]);

  const onNodesChange = useCallback((changes: NodeChange<CanvasNode>[]) => {
    for (const c of changes) {
      if (c.type === 'position' && c.dragging && c.position) {
        const y = c.position.y;
        setDragY((prev) => ({ ...prev, [c.id]: y }));
      }
    }
  }, []);

  const onNodeDragStop = useCallback(
    (_: unknown, node: CanvasNode) => {
      setDragY((prev) => {
        const { [node.id]: _gone, ...rest } = prev;
        return rest;
      });
      if (node.type !== 'chip') return;
      const lane = Math.round((node.position.y + CHIP.height / 2) / rowH);
      const was = layout.nodes.find((p) => p.id === node.id)?.lane;
      // 자동 자리 그대로 놓았으면 고정하지 않는다 (살짝 건드린 것)
      if (lane === was && !node.data.pinned) return;
      update((m) => setLane(m, node.id, lane));
    },
    [update, rowH, layout],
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
        onNodeClick={(_, n) => n.selectable !== false && onSelect({ kind: 'node', id: n.id })}
        onEdgeClick={(_, e) => onSelect({ kind: 'edge', from: e.source, to: e.target })}
        onPaneClick={() => onSelect(null)}
        // 키보드로는 緣만 끊긴다. 노드 지우기는 패널 버튼으로만 (실수 방지)
        onBeforeDelete={async ({ edges: doomed }) => ({ nodes: [], edges: doomed })}
        deleteKeyCode={['Backspace', 'Delete']}
        selectionOnDrag={false}
        multiSelectionKeyCode={null}
        fitView
        minZoom={0.15}
      >
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

/** 노드 칩 — 지도 그림(NodeChip · StackRow) 그대로. 고른 것은 고리, 고정한 것은 왼쪽 위 핀 */
function ChipView({ data, selected }: NodeProps<Node<ChipData, 'chip'>>) {
  const h = CHIP.height;
  return (
    <div className="group relative cursor-ns-resize" style={{ width: data.width, height: h }}>
      {data.polished && <Polished />}
      <svg width={data.width} height={h} overflow="visible" className="absolute top-0 left-0">
        <g transform={`translate(0,${h / 2})`}>
          <NodeChip kind={data.kind} label={data.label} width={data.width} period={data.period} open={data.open} ring={selected} />
          {data.stacks.length > 0 && <StackRow names={data.stacks} label={data.label} />}
        </g>
      </svg>
      {data.pinned && (
        <span title="줄 고정됨 — 노드 패널에서 풀기" className="absolute -top-2 -left-2 grid size-4 place-items-center rounded-full bg-seal text-paper">
          <svg viewBox="0 0 16 16" className="size-2.5" fill="currentColor" aria-hidden>
            <path d="M10.5 1.5 14.5 5.5 12 6.5 9.5 9l.5 3.5-1.5 1.5-3-3-3.5 3.5-1-1L5 10 2 7l1.5-1.5L7 6l2.5-2.5z" />
          </svg>
        </span>
      )}
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

/** 임시: 손 다 본 칩 — 초록 테두리 + 오른쪽 위 ✓ (usePolished) */
function Polished() {
  return (
    <>
      <span aria-hidden className="pointer-events-none absolute -inset-[6px] rounded-full bg-emerald-400/25 ring-[3px] ring-emerald-500 dark:bg-emerald-400/15" />
      <span
        title="손 다 봄"
        className="absolute -top-3 -right-3 z-10 grid size-6 place-items-center rounded-full bg-emerald-500 text-sm leading-none font-bold text-white shadow dark:bg-emerald-600"
      >
        ✓
      </span>
    </>
  );
}

/** 구역 이름표 — 지도의 LandTag 모양. 구역을 고르고 緣을 잇는 손잡이 */
function TagView({ data, selected }: NodeProps<Node<TagData, 'tag'>>) {
  return (
    <div
      style={{ height: TAG.height }}
      className={`relative flex items-center rounded-full border bg-paper px-2.5 text-[11px] font-semibold whitespace-nowrap ${
        selected ? 'border-seal text-ink ring-1 ring-seal' : data.polished ? 'border-emerald-500 text-ink' : 'border-line text-ink-mute'
      }`}
    >
      <Handle type="target" position={Position.Left} />
      {data.polished && <span className="mr-1 text-emerald-600 dark:text-emerald-400">✓</span>}
      {data.title}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

/** 구역 땅 — 배경일 뿐 (누를 수 없음) */
function LandView({ data }: NodeProps<Node<LandData, 'land'>>) {
  return <div style={{ width: data.w, height: data.h }} className={`rounded-[18px] ${data.inner ? 'bg-surface-deep' : 'bg-surface'}`} />;
}

/** 연도 · 달 눈금 · 지금 세로줄 + 줄마다 옅은 가로줄 (끌어 놓을 자리) */
function GuidesView({ data }: NodeProps<Node<GuideData, 'guides'>>) {
  const { layout, rows, rowH } = data;
  const height = rows * rowH;
  return (
    <svg width={layout.width + 200} height={height} overflow="visible" className="pointer-events-none">
      {Array.from({ length: rows }, (_, i) => (
        <line key={i} x1={0} x2={layout.width} y1={(i + 0.5) * rowH} y2={(i + 0.5) * rowH} className="stroke-ink/8" strokeDasharray="2 6" />
      ))}
      {layout.years.map((y) => (
        <g key={y.year}>
          <line x1={y.x} x2={y.x} y1={-24} y2={height} className="stroke-ink/20" strokeDasharray="4 4" />
          <text x={y.x + 4} y={-10} fontSize={12} className="fill-ink-faint">
            {y.year}
          </text>
        </g>
      ))}
      <line x1={layout.nowX} x2={layout.nowX} y1={-24} y2={height} className="stroke-seal/60" />
      <text x={layout.nowX + 4} y={-10} fontSize={11} className="fill-seal">
        지금 ({data.now})
      </text>
    </svg>
  );
}

const NODE_TYPES = { chip: ChipView, tag: TagView, land: LandView, guides: GuidesView };
