/**
 * Custom Node Components Index
 */

import { TriggerNode } from './TriggerNode';
import { ActionNode } from './ActionNode';
import { OutputNode } from './OutputNode';
import { LogicNode } from './LogicNode';
import { TransformNode } from './TransformNode';

/**
 * Map of node types to their React components
 */
export const nodeTypes = {
  trigger: TriggerNode,
  action: ActionNode,
  output: OutputNode,
  logic: LogicNode,
  transform: TransformNode,
};
