/**
 * Flow Editor Types
 * =================
 * Type definitions for the visual flow editor
 */

import type { Node, Edge } from '@xyflow/react';
import type { FlowEdge, NodeCategory } from '@/types';

/**
 * Node execution status during flow run
 */
export type NodeExecutionStatus = 'running' | 'success' | 'error';

/**
 * Extended node data for React Flow
 */
export interface FlowNodeData extends Record<string, unknown> {
  nodeType: string;
  label: string;
  category: NodeCategory;
  icon: string;
  properties: Record<string, unknown>;
  isExecuting?: boolean;
  executionStatus?: NodeExecutionStatus;
}

/**
 * React Flow node type with our custom data
 */
export type FlowEditorNode = Node<FlowNodeData>;

/**
 * React Flow edge type
 */
export type FlowEditorEdge = Edge;

/**
 * Convert FlowForge edges to React Flow format
 */
export function toReactFlowEdges(edges: FlowEdge[]): FlowEditorEdge[] {
  return edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    sourceHandle: edge.sourceHandle,
    target: edge.target,
    targetHandle: edge.targetHandle,
    label: edge.label,
    animated: edge.animated,
  }));
}

/**
 * Convert React Flow format back to FlowForge format
 */
export function fromReactFlowEdges(edges: FlowEditorEdge[]): FlowEdge[] {
  return edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    sourceHandle: edge.sourceHandle || 'output',
    target: edge.target,
    targetHandle: edge.targetHandle || 'input',
    label: typeof edge.label === 'string' ? edge.label : undefined,
    animated: edge.animated,
  }));
}

/**
 * One tone per category, matching the step tones in the fulfillment studio
 */
export const categoryColor: Record<NodeCategory, string> = {
  trigger: '#b7a6ff',
  action: '#82bfff',
  logic: '#f6bd76',
  transform: '#7ed3d8',
  output: '#f5a2c5',
};

/**
 * Category labels and icons
 */
export const categoryConfig: Record<NodeCategory, { label: string; icon: string }> = {
  trigger: { label: 'المشغلات', icon: 'Zap' },
  action: { label: 'الإجراءات', icon: 'Play' },
  logic: { label: 'المنطق', icon: 'GitBranch' },
  output: { label: 'المخرجات', icon: 'Send' },
  transform: { label: 'التحويل', icon: 'RefreshCw' },
};
