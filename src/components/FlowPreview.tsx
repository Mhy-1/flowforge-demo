import { categoryColor } from './flow-editor/types';
import type { Flow } from '@/types';

const width = 204,
  height = 84;

// The card thumbnail is the saved graph itself, drawn from node positions and links.
export function FlowPreview({ nodes, edges }: Pick<Flow, 'nodes' | 'edges'>) {
  if (!nodes.length) return <div className="flowPreview blank">لا توجد عقد بعد</div>;
  const at = new Map(nodes.map((node) => [node.id, node.position]));
  const xs = nodes.map((node) => node.position.x),
    ys = nodes.map((node) => node.position.y);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const w = Math.max(...xs) - left + width,
    h = Math.max(...ys) - top + height;
  // Keep a small graph from filling the card with one oversized node.
  const boxWidth = Math.max(w, 900) + 80,
    boxHeight = Math.max(h, 260) + 60;
  const box = [left + w / 2 - boxWidth / 2, top + h / 2 - boxHeight / 2, boxWidth, boxHeight];
  return (
    <svg className="flowPreview" viewBox={box.join(' ')} aria-hidden="true">
      {edges.map((edge) => {
        const from = at.get(edge.source),
          to = at.get(edge.target);
        if (!from || !to) return null;
        const x = from.x + width,
          y = from.y + height / 2,
          endY = to.y + height / 2;
        const bend = Math.max((to.x - x) / 2, 24);
        return (
          <path
            key={edge.id}
            d={`M${x} ${y}C${x + bend} ${y} ${to.x - bend} ${endY} ${to.x} ${endY}`}
          />
        );
      })}
      {nodes.map(({ id, position: { x, y }, data }) => (
        <g key={id} transform={`translate(${x} ${y})`}>
          <rect className="body" width={width} height={height} rx="16" />
          <rect x="16" y="20" width="44" height="44" rx="11" fill={categoryColor[data.category]} />
          <rect className="line" x="76" y="27" width="96" height="11" rx="5.5" />
          <rect className="line" x="76" y="48" width="60" height="9" rx="4.5" />
        </g>
      ))}
    </svg>
  );
}
