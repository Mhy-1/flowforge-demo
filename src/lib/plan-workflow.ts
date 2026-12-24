import type { Flow, FlowNode } from '@/types';

// Preview the selected branch without ever evaluating a user's condition or code.
// Wait for every incoming decision before scheduling a join; any active input reaches it.
export function planWorkflow({ nodes, edges }: Pick<Flow, 'nodes' | 'edges'>): FlowNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const pending = new Map(nodes.map((n) => [n.id, 0]));
  const outgoing = new Map<string, Flow['edges']>();
  for (const edge of edges) {
    if (!byId.has(edge.source) || !byId.has(edge.target))
      throw new Error('إحدى الوصلات تشير إلى عقدة مفقودة.');
    if (
      byId.get(edge.source)?.data.nodeType === 'if-node' &&
      !['true', 'false'].includes(edge.sourceHandle)
    ) {
      throw new Error('اختر منفذ نعم أو لا لوصلة الشرط.');
    }
    pending.set(edge.target, pending.get(edge.target)! + 1);
    const list = outgoing.get(edge.source) ?? [];
    list.push(edge);
    outgoing.set(edge.source, list);
  }
  const queue = nodes.filter((n) => pending.get(n.id) === 0);
  const active = new Set(queue.map((n) => n.id));
  const plan: FlowNode[] = [];
  for (const node of queue) {
    const reached = active.has(node.id);
    if (reached) plan.push(node);
    const branch = previewBranch(node);
    for (const edge of outgoing.get(node.id) ?? []) {
      if (reached && (!branch || edge.sourceHandle === branch)) active.add(edge.target);
      const count = pending.get(edge.target)! - 1;
      pending.set(edge.target, count);
      if (!count) queue.push(byId.get(edge.target)!);
    }
  }
  if (queue.length !== nodes.length)
    throw new Error('توجد حلقة في المسار. افصل الوصلة الدائرية قبل التشغيل.');
  return plan;
}

export function previewBranch(node: FlowNode) {
  if (node.data.nodeType !== 'if-node') return null;
  return node.data.properties.previewBranch === 'false' ? 'false' : 'true';
}
