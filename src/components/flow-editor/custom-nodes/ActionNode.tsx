'use client';

/**
 * Action Node Component
 */

import { memo } from 'react';
import { type NodeProps } from '@xyflow/react';
import { BaseNode } from './BaseNode';
import type { FlowEditorNode } from '../types';

function ActionNodeComponent(props: NodeProps<FlowEditorNode>) {
  const { data } = props;

  const getUrlPreview = () => {
    if (data.nodeType === 'http-request' && data.properties.url) {
      const url = String(data.properties.url);
      try {
        const parsed = new URL(url);
        return parsed.hostname;
      } catch {
        return url.slice(0, 25) + (url.length > 25 ? '...' : '');
      }
    }
    return null;
  };

  const urlPreview = getUrlPreview();
  const method = typeof data.properties.method === 'string' ? data.properties.method : undefined;

  return (
    <BaseNode {...props}>
      {method ? (
        <>
          <span className="nodeTag" dir="ltr">
            {method}
          </span>
          {urlPreview && (
            <bdi className="truncate" dir="ltr">
              {urlPreview}
            </bdi>
          )}
        </>
      ) : (
        'إعداد الإجراء'
      )}
    </BaseNode>
  );
}

export const ActionNode = memo(ActionNodeComponent);
