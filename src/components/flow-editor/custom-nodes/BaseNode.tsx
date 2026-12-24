'use client';

/**
 * Base Node Component
 * ===================
 * Shared wrapper component for all custom nodes
 */

import { NodeSymbol } from '../NodeSymbol';
import { memo, type ReactNode } from 'react';
import { Check, LoaderCircle, X } from 'lucide-react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { FlowEditorNode, NodeExecutionStatus } from '../types';
import { categoryColor } from '../types';

interface BaseNodeProps extends NodeProps<FlowEditorNode> {
  children?: ReactNode;
  showInput?: boolean;
  showOutput?: boolean;
}

const executionStates = {
  running: { icon: LoaderCircle, label: 'قيد التشغيل' },
  success: { icon: Check, label: 'نجاح' },
  error: { icon: X, label: 'فشل' },
} satisfies Record<NodeExecutionStatus, unknown>;

function BaseNodeComponent({ data, showInput = true, showOutput = true, children }: BaseNodeProps) {
  const state = data.executionStatus && executionStates[data.executionStatus];

  return (
    <div className="flowNode" data-state={data.executionStatus}>
      {state && (
        <span className="flowNodeState">
          <state.icon size={13} aria-hidden="true" />
          {state.label}
        </span>
      )}
      {/* Input on the incoming side of the graph */}
      {showInput && <Handle type="target" position={Position.Left} id="input" />}

      <div className="flowNodeHead">
        <span className="nodeSymbol" style={{ color: categoryColor[data.category] }}>
          <NodeSymbol type={data.nodeType} />
        </span>
        <span className="flowNodeName" title={data.label}>
          {data.label}
        </span>
      </div>
      {children && <div className="flowNodeBody">{children}</div>}

      {/* Output Handle - Outgoing side of the graph */}
      {showOutput && <Handle type="source" position={Position.Right} id="output" />}
    </div>
  );
}

export const BaseNode = memo(BaseNodeComponent);
