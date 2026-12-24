'use client';

/**
 * Logic Node Component
 */

import { memo } from 'react';
import { type NodeProps, Handle, Position } from '@xyflow/react';
import { BaseNode } from './BaseNode';
import type { FlowEditorNode } from '../types';

function LogicNodeComponent(props: NodeProps<FlowEditorNode>) {
  const { data } = props;
  if (data.nodeType !== 'if-node') return <BaseNode {...props} />;

  return (
    <BaseNode {...props} showOutput={false}>
      الفرع التجريبي {data.properties.previewBranch === 'false' ? 'لا' : 'نعم'}
      {/* Multiple Output Handles for branches - Outgoing side of the graph */}
      <Handle type="source" position={Position.Right} id="true" style={{ top: '30%' }} />
      <Handle type="source" position={Position.Right} id="false" style={{ top: '72%' }} />
      <span className="branchLabel" style={{ top: '30%' }}>
        نعم
      </span>
      <span className="branchLabel" style={{ top: '72%' }}>
        لا
      </span>
    </BaseNode>
  );
}

export const LogicNode = memo(LogicNodeComponent);
