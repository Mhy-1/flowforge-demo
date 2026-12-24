'use client';

/**
 * Output Node Component
 */

import { memo } from 'react';
import { type NodeProps } from '@xyflow/react';
import { BaseNode } from './BaseNode';
import type { FlowEditorNode } from '../types';

const levelLabels: Record<string, string> = {
  debug: 'تصحيح',
  info: 'معلومات',
  warn: 'تحذير',
  error: 'خطأ',
};

function OutputNodeComponent(props: NodeProps<FlowEditorNode>) {
  const { logLevel, message } = props.data.properties;
  const level = typeof logLevel === 'string' && logLevel ? logLevel : undefined;
  const text = typeof message === 'string' && message ? message : undefined;

  return (
    <BaseNode {...props}>
      {level && (
        <span className="nodeTag" data-level={level}>
          {levelLabels[level] || level}
        </span>
      )}
      {text && (
        <span className="truncate" dir="auto">
          {text}
        </span>
      )}
      {!level && !text && 'معاينة المخرج'}
    </BaseNode>
  );
}

export const OutputNode = memo(OutputNodeComponent);
