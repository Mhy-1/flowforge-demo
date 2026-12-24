import { z } from 'zod';
import type { FlowNode, FlowEdge } from '@/types';
import { planWorkflow } from './plan-workflow';

const key = z.string().trim().min(1);
const properties = z.record(z.unknown()).default({});
const displayProperties = z
  .object({
    method: z.string().optional(),
    url: z.string().optional(),
    path: z.string().optional(),
    schedule: z.string().optional(),
    timezone: z.string().optional(),
    model: z.string().optional(),
    mode: z.string().optional(),
    field: z.string().optional(),
    to: z.string().optional(),
    subject: z.string().optional(),
    chatId: z.union([z.string(), z.number().finite()]).optional(),
    parseMode: z.string().optional(),
    message: z.string().optional(),
    logLevel: z.preprocess(
      (v) => (v === '' ? 'info' : v),
      z.enum(['debug', 'info', 'warn', 'error']).optional(),
    ),
    simulateFailure: z.boolean().optional(),
    previewBranch: z.preprocess((v) => (v === '' ? 'true' : v), z.enum(['true', 'false']).optional()),
  })
  .passthrough()
  .default({});
const nodeData = z
  .object({
    nodeType: key,
    label: key,
    category: z.enum(['trigger', 'action', 'logic', 'transform', 'output']),
    icon: z.string(),
    properties,
  })
  .passthrough();
const node = z
  .object({
    id: key,
    type: key,
    label: z.string().optional(),
    position: z.object({ x: z.number().finite(), y: z.number().finite() }),
    data: nodeData,
  })
  .passthrough();
const edge = z
  .object({
    id: key,
    source: key,
    target: key,
    sourceHandle: key.nullish().transform((handle) => handle ?? 'output'),
    targetHandle: key.nullish().transform((handle) => handle ?? 'input'),
    label: z.string().optional(),
    animated: z.boolean().optional(),
  })
  .passthrough();
const workflow = z.object({
  name: key,
  description: z.string().optional(),
  nodes: z.array(node),
  edges: z.array(edge),
  settings: z
    .object({
      timeout: z.number().finite().optional(),
      retryOnFail: z.boolean().optional(),
      retryCount: z.number().finite().optional(),
      retryDelayMs: z.number().finite().optional(),
      saveToHistory: z.boolean().optional(),
      notifyOnSuccess: z.boolean().optional(),
      notifyOnFailure: z.boolean().optional(),
    })
    .passthrough()
    .default({}),
});

const timestamp = z.string().refine((value) => Number.isFinite(Date.parse(value)));

// Stored drafts can be empty or contain a graph that still needs repair.
export const storedWorkflow = workflow
  .extend({
    id: key,
    status: z.enum(['draft', 'active', 'paused', 'archived']),
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  .passthrough();

export const workflowFile = workflow
  .extend({
    nodes: z
      .array(node.extend({ data: nodeData.extend({ properties: displayProperties }) }))
      .min(1, 'أضف عقدة واحدة على الأقل إلى المسار.'),
  })
  .transform((graph) => ({ ...graph, edges: normalizeHandles(graph.nodes, graph.edges) }))
  .superRefine(({ nodes, edges }, context) => {
    const byId = new Map(nodes.map((item) => [item.id, item.data]));
    const edgeIds = new Set(edges.map((item) => item.id));
    if (byId.size !== nodes.length || edgeIds.size !== edges.length) {
      context.addIssue({ code: 'custom', message: 'توجد معرّفات مكررة للعقد أو الوصلات.' });
      return;
    }

    for (const { source, target, sourceHandle, targetHandle } of edges) {
      const from = byId.get(source);
      const to = byId.get(target);
      const validOutput =
        from?.nodeType === 'if-node'
          ? from.category === 'logic' && (sourceHandle === 'true' || sourceHandle === 'false')
          : sourceHandle === 'output';
      if (
        !from ||
        !to ||
        source === target ||
        to.category === 'trigger' ||
        targetHandle !== 'input' ||
        !validOutput
      ) {
        context.addIssue({ code: 'custom', message: 'توجد وصلة غير صالحة بين عقد المسار.' });
        return;
      }
    }

    try {
      planWorkflow({ nodes, edges });
    } catch (error) {
      context.addIssue({
        code: 'custom',
        message: error instanceof Error ? error.message : 'تعذّر التحقق من الوصلات.',
      });
    }
  });

// Switch and merge once shared IF's two handles. Resolve their old references on read,
// without rewriting a user's saved data merely because they opened the library.
export function normalizeHandles(nodes: FlowNode[], edges: FlowEdge[]): FlowEdge[] {
  const single = new Set(
    nodes.filter((n) => n.data.category === 'logic' && n.data.nodeType !== 'if-node').map((n) => n.id),
  );
  return edges.map((e) =>
    single.has(e.source) && (e.sourceHandle === 'true' || e.sourceHandle === 'false')
      ? { ...e, sourceHandle: 'output' }
      : e,
  );
}
