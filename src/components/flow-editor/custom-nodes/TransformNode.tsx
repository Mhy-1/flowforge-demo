'use client';

/**
 * Transform Node Component
 */

import { memo } from 'react';
import { type NodeProps } from '@xyflow/react';
import { BaseNode } from './BaseNode';
import type { FlowEditorNode } from '../types';

function TransformNodeComponent(props: NodeProps<FlowEditorNode>) {
  return <BaseNode {...props}>تحويل البيانات</BaseNode>;
}

export const TransformNode = memo(TransformNodeComponent);
