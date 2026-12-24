import { NodeSymbol } from './flow-editor/NodeSymbol';
import { failedStep, linksTaken } from '@/lib/run-trace';
import { normalizeHandles } from '@/lib/workflow-file';
import type { Flow, Run } from '@/types';

const node = { width: 204, height: 84 };
const tile = 92;

/**
 * The card's picture is the saved graph itself, drawn the way the studio draws an order.
 * Tape covers what the latest run went through, so a glance shows how far it got.
 */
export function FlowPreview({ nodes, edges, run }: Pick<Flow, 'nodes' | 'edges'> & { run?: Run }) {
  if (!nodes.length) return <div className="flowPreview blank">لا توجد عقد بعد</div>;
  const centre = new Map(
    nodes.map(({ id, position: { x, y } }) => [id, { x: x + node.width / 2, y: y + node.height / 2 }]),
  );
  const ran = new Set(run?.logs.map((log) => log.nodeId));
  // What the run recorded, or for an older run what its log says about the graph as it is now.
  const taken = run?.taken ? new Set(run.taken) : linksTaken(normalizeHandles(nodes, edges), run?.logs ?? []);
  const failed = run && failedStep(run);
  const stateOf = (id: string) => (id === failed ? 'failed' : ran.has(id) ? 'done' : undefined);

  const xs = [...centre.values()].map(({ x }) => x),
    ys = [...centre.values()].map(({ y }) => y);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const width = Math.max(...xs) - left,
    height = Math.max(...ys) - top;
  // Keep a small graph from filling the card with one oversized step.
  const boxWidth = Math.max(width + tile, 720) + 90,
    boxHeight = Math.max(height + tile, 230) + 70;
  const box = [left + width / 2 - boxWidth / 2, top + height / 2 - boxHeight / 2, boxWidth, boxHeight];
  return (
    <svg className="flowPreview" viewBox={box.join(' ')} aria-hidden="true">
      {edges.map((edge) => {
        const from = centre.get(edge.source),
          to = centre.get(edge.target);
        if (!from || !to) return null;
        const bend = Math.max((to.x - from.x) / 2, 24);
        return (
          <path
            key={edge.id}
            data-state={taken.has(edge.id) ? stateOf(edge.target) : undefined}
            d={`M${from.x} ${from.y}C${from.x + bend} ${from.y} ${to.x - bend} ${to.y} ${to.x} ${to.y}`}
          />
        );
      })}
      {nodes.map(({ id, data }) => {
        const { x, y } = centre.get(id)!;
        return (
          <g key={id} data-state={stateOf(id)}>
            <rect x={x - tile / 2} y={y - tile / 2} width={tile} height={tile} rx="28" />
            <NodeSymbol type={data.nodeType} x={x - 21} y={y - 21} size={42} strokeWidth={1.8} />
          </g>
        );
      })}
    </svg>
  );
}
