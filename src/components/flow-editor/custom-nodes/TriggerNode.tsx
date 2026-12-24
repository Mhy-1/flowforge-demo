'use client';

/**
 * Trigger Node Component
 */

import { memo } from 'react';
import { type NodeProps } from '@xyflow/react';
import { BaseNode } from './BaseNode';
import type { FlowEditorNode } from '../types';

function TriggerNodeComponent(props: NodeProps<FlowEditorNode>) {
  return (
    <BaseNode {...props} showInput={false}>
      نقطة بداية المسار
    </BaseNode>
  );
}

export const TriggerNode = memo(TriggerNodeComponent);
