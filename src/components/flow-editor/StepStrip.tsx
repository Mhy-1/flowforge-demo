import { useEffect, useRef } from 'react';
import type { FlowEditorNode } from './types';
import { NodeSymbol } from './NodeSymbol';

type Props = {
  nodes: FlowEditorNode[];
  selected?: string;
  disabled: boolean;
  onInspect: (node: FlowEditorNode) => void;
};
const labels = {
  success: 'نجاح',
  error: 'فشل',
  running: 'قيد التشغيل',
};

export function StepStrip({ nodes, selected, disabled, onInspect }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  const active = nodes.find((n) => n.data.isExecuting)?.id;
  useEffect(() => {
    const current = strip.current?.querySelector('[data-state="running"]');
    if (current && strip.current?.clientWidth)
      current.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [active]);
  if (!nodes.length) return null;
  return (
    <div ref={strip} className="stepStrip" role="group" aria-label="خطوات المسار">
      {nodes.map((node) => {
        const status = node.data.executionStatus;
        return (
          <button
            key={node.id}
            aria-pressed={selected === node.id}
            data-state={status}
            disabled={disabled}
            onClick={() => onInspect(node)}
          >
            <NodeSymbol type={node.data.nodeType} />
            <bdi>{node.data.label}</bdi>
            {status && <small>{labels[status]}</small>}
          </button>
        );
      })}
    </div>
  );
}
