import { z } from 'zod';
import { workflowFile, normalizeHandles, storedWorkflow } from './workflow-file';
import type { Flow, Run } from '@/types';
import { sampleFlows } from '../data/mock-flows';
import { sampleRuns } from '../data/mock-runs';
import { generateId } from './utils';

const STORAGE_KEYS = {
  flows: 'flowforge-demo-flows',
  runs: 'flowforge-demo-runs',
} as const;
const unavailableWarning =
  'تعذّر الوصول إلى تخزين المتصفح. تغييرات المكتبة مؤقتة وتُفقد عند إعادة تحميل الصفحة.';
const corruptWarning =
  'تعذّرت قراءة بعض بيانات المكتبة. بقيت البيانات الأصلية في المتصفح، وتغييرات هذه الجلسة مؤقتة.';

const timestamp = z.string().refine((value) => Number.isFinite(Date.parse(value)));
const storedRun = z
  .object({
    id: z.string().min(1),
    flowId: z.string().min(1),
    flowName: z.string(),
    status: z.enum(['pending', 'running', 'success', 'completed', 'failed', 'cancelled']),
    triggerType: z.enum(['manual', 'webhook', 'schedule', 'event']),
    logs: z.array(
      z
        .object({
          id: z.string(),
          runId: z.string(),
          nodeId: z.string(),
          nodeName: z.string().optional(),
          level: z.enum(['debug', 'info', 'warn', 'error']),
          message: z.string(),
          data: z.unknown(),
          createdAt: timestamp,
        })
        .passthrough(),
    ),
    error: z.string().optional(),
    startedAt: timestamp.optional(),
    finishedAt: timestamp.optional(),
    completedAt: timestamp.optional(),
    durationMs: z.number().finite().optional(),
    taken: z.array(z.string()).optional(),
    createdAt: timestamp,
  })
  .passthrough();

type LibrarySnapshot = { flows: readonly Flow[]; runs: readonly Run[] };
type LibraryData = { flows: Flow[] | null; runs: Run[] | null };
type StoredList<Item> = { raw: string | null; items: Item[] | null; warning?: string };

const libraryListeners = new Set<() => void>();
let data: LibraryData = { flows: null, runs: null };
let storedFlows: StoredList<Flow> = { raw: null, items: null };
let storedRuns: StoredList<Run> = { raw: null, items: null };
let libraryCache: { data: LibraryData; snapshot: LibrarySnapshot } | undefined;
let storageWarning: string | null = null;

function readList<Item>(
  key: string,
  schema: z.ZodType<Item, z.ZodTypeDef, unknown>,
  previous: StoredList<Item>,
): StoredList<Item> {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return { ...previous, warning: unavailableWarning };
  }
  if (raw === previous.raw) return previous;
  if (raw === null) return { raw, items: null };

  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    return { raw, items: previous.items ?? [], warning: corruptWarning };
  }
  if (!Array.isArray(decoded)) return { raw, items: previous.items ?? [], warning: corruptWarning };

  const items = decoded.flatMap((entry: unknown) => {
    const parsed = schema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
  return { raw, items, warning: items.length < decoded.length ? corruptWarning : undefined };
}

function readLibrary(): LibraryData {
  if (typeof window === 'undefined' || storageWarning) return data;

  const flows = readList<Flow>(STORAGE_KEYS.flows, storedWorkflow, storedFlows);
  const runs = readList<Run>(STORAGE_KEYS.runs, storedRun, storedRuns);
  if (storedFlows !== flows || storedRuns !== runs) {
    storedFlows = flows;
    storedRuns = runs;
    data = { flows: flows.items, runs: runs.items };
  }

  storageWarning = flows.warning ?? runs.warning ?? null;
  // A snapshot read can discover a failure while React is rendering.
  if (storageWarning) queueMicrotask(notifyLibrary);
  return data;
}

function writeLibrary(changes: Partial<LibraryData>) {
  if (!storageWarning && typeof window !== 'undefined') {
    const flows = changes.flows && JSON.stringify(changes.flows);
    const runs = changes.runs && JSON.stringify(changes.runs);
    try {
      if (flows && changes.flows) {
        window.localStorage.setItem(STORAGE_KEYS.flows, flows);
        storedFlows = { raw: flows, items: changes.flows };
      }
      if (runs && changes.runs) {
        window.localStorage.setItem(STORAGE_KEYS.runs, runs);
        storedRuns = { raw: runs, items: changes.runs };
      }
    } catch {
      storageWarning = unavailableWarning;
    }
  }
  data = { ...data, ...changes };
  notifyLibrary();
}

function newestRuns({ flows, runs }: LibraryData): Run[] {
  const flowIds = new Set(flows?.map((flow) => flow.id));
  const seen = new Set<string>();
  return (runs ?? [])
    .filter((run) => flowIds.has(run.flowId))
    .sort(
      (a, b) =>
        Date.parse(b.startedAt ?? b.createdAt) - Date.parse(a.startedAt ?? a.createdAt) ||
        Date.parse(b.createdAt) - Date.parse(a.createdAt),
    )
    .filter((run) => {
      if (seen.has(run.id)) return false;
      seen.add(run.id);
      return true;
    })
    .map((run) =>
      run.status === 'pending' || run.status === 'running' ? { ...run, status: 'cancelled' } : run,
    );
}

export function getLibrarySnapshot(): LibrarySnapshot | null {
  const current = readLibrary();
  if (current.flows === null && current.runs === null && !storageWarning) return null;

  // Keep the snapshot stable between storage changes for useSyncExternalStore.
  if (libraryCache?.data !== current) {
    libraryCache = {
      data: current,
      snapshot: structuredClone({ flows: current.flows ?? [], runs: newestRuns(current) }),
    };
  }
  return libraryCache.snapshot;
}

export function getStorageWarning(): string | null {
  return storageWarning;
}

export function subscribeToLibrary(listener: () => void): () => void {
  const browser = window;
  function handleStorage(event: StorageEvent) {
    if (!event.key || event.key === STORAGE_KEYS.flows || event.key === STORAGE_KEYS.runs) listener();
  }
  browser.addEventListener('storage', handleStorage);
  libraryListeners.add(listener);
  return () => {
    browser.removeEventListener('storage', handleStorage);
    libraryListeners.delete(listener);
  };
}

function notifyLibrary() {
  libraryListeners.forEach((listener) => listener());
}

export function getFlows(): Flow[] {
  return structuredClone(readLibrary().flows ?? []);
}

export function getFlow(id: string): Flow | null {
  const stored = readLibrary().flows?.find((flow) => flow.id === id);
  if (!stored) return null;
  const flow = structuredClone(stored);
  return { ...flow, edges: normalizeHandles(flow.nodes, flow.edges) };
}

export function createFlow(flow: Omit<Flow, 'id' | 'createdAt' | 'updatedAt'>): Flow {
  const flows = readLibrary().flows ?? [];
  const now = new Date().toISOString();
  const created = storedWorkflow.parse({ ...flow, id: generateId(), createdAt: now, updatedAt: now });
  writeLibrary({ flows: [...flows, structuredClone(created)] });
  return created;
}

export function updateFlow(
  id: string,
  updates: Partial<Omit<Flow, 'id' | 'createdAt'>>,
  expectedUpdatedAt?: string,
): Flow | null {
  const flows = [...(readLibrary().flows ?? [])];
  const index = flows.findIndex((flow) => flow.id === id);
  if (index === -1) return null;
  const previous = flows[index];
  if (expectedUpdatedAt !== undefined && previous.updatedAt !== expectedUpdatedAt) return null;

  const updated = storedWorkflow.parse({
    ...previous,
    ...updates,
    id: previous.id,
    createdAt: previous.createdAt,
    updatedAt: new Date(Math.max(Date.now(), Date.parse(previous.updatedAt) + 1)).toISOString(),
  });
  flows[index] = structuredClone(updated);
  writeLibrary({ flows });
  return updated;
}

export function deleteFlow(id: string, expectedUpdatedAt?: string): boolean {
  const current = readLibrary();
  const target = current.flows?.find((flow) => flow.id === id);
  if (!target || (expectedUpdatedAt !== undefined && expectedUpdatedAt !== target.updatedAt))
    return false;
  const flows = current.flows?.filter((flow) => flow.id !== id);
  if (!flows || flows.length === current.flows?.length) return false;

  writeLibrary({ flows, runs: (current.runs ?? []).filter((run) => run.flowId !== id) });
  return true;
}

export function duplicateFlow(id: string): Flow | null {
  const flow = getFlow(id);
  if (!flow) return null;
  return createFlow({
    name: `${flow.name} (نسخة)`,
    description: flow.description,
    nodes: flow.nodes,
    edges: flow.edges,
    settings: flow.settings,
    status: 'draft',
  });
}

export function getRuns(): Run[] {
  return structuredClone(newestRuns(readLibrary()));
}

export function getFlowRuns(flowId: string): Run[] {
  return getRuns().filter((run) => run.flowId === flowId);
}

export function getRun(id: string): Run | null {
  return getRuns().find((run) => run.id === id) ?? null;
}

export function recordCompletedRun(
  run: Run & { status: Exclude<Run['status'], 'pending' | 'running'> },
): boolean {
  const current = readLibrary();
  if (!current.flows?.some((flow) => flow.id === run.flowId)) return false;
  const records = (current.runs ?? []).filter((previous) => previous.id !== run.id);
  const runs = newestRuns({ ...current, runs: [structuredClone(run), ...records] }).slice(0, 50);
  writeLibrary({ runs });
  return true;
}

export function serializeFlow(flow: Flow): string {
  return JSON.stringify(
    {
      name: flow.name,
      description: flow.description,
      nodes: flow.nodes,
      edges: flow.edges,
      settings: flow.settings,
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
    },
    null,
    2,
  );
}

export function exportFlow(id: string): string | null {
  const flow = getFlow(id);
  return flow ? serializeFlow(flow) : null;
}

export function importFlow(value: unknown): Flow | null {
  const parsed = workflowFile.safeParse(value);
  if (!parsed.success) return null;
  return createFlow({
    ...parsed.data,
    description: parsed.data.description ?? '',
    status: 'draft',
  });
}

export function initializeMockData(): void {
  if (typeof window === 'undefined') return;
  const current = readLibrary();
  const flows = current.flows ?? structuredClone(sampleFlows);
  const ids = new Set(flows.map((flow) => flow.id));
  const changes: Partial<LibraryData> = {};
  if (current.flows === null) changes.flows = flows;
  if (current.runs === null)
    changes.runs = structuredClone(sampleRuns.filter((run) => ids.has(run.flowId)));
  if (changes.flows || changes.runs) writeLibrary(changes);
}
