import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test, type TestContext } from 'node:test';
import { sampleFlows } from '../src/data/mock-flows';
import { sampleRuns } from '../src/data/mock-runs';
import type { LogEntry } from '../src/types';

const load = createRequire(__filename);
const flowsKey = 'flowforge-demo-flows';
const runsKey = 'flowforge-demo-runs';

function openLibrary(t: TestContext, values: Record<string, string> = {}) {
  const entries = new Map(Object.entries(values));
  const writes: string[] = [];
  const localStorage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem(key: string, value: string) {
      writes.push(key);
      entries.set(key, value);
    },
  };
  const window = Object.assign(new EventTarget(), { localStorage });
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: window });
  t.after(() => {
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  });

  delete load.cache[load.resolve('../src/lib/mock-db')];
  delete load.cache[load.resolve('../src/lib/mock-executor')];
  const db = load('../src/lib/mock-db') as typeof import('../src/lib/mock-db');
  const executor = load('../src/lib/mock-executor') as typeof import('../src/lib/mock-executor');
  return { db, executor, entries, localStorage, window, writes };
}

const emptyLibrary = () => ({ [flowsKey]: '[]', [runsKey]: '[]' });

function observeRun() {
  const logs: LogEntry[] = [];
  const started: string[] = [];
  const completed: string[] = [];
  let finished = false;
  return {
    logs,
    started,
    completed,
    isFinished: () => finished,
    callbacks: {
      onLog: (log: LogEntry) => logs.push(log),
      onNodeStart: (id: string) => started.push(id),
      onNodeComplete: (id: string) => completed.push(id),
      onComplete: () => {
        finished = true;
      },
    },
  };
}

test('flow saves reject stale versions and draft export performs no write', (t) => {
  const { db, writes } = openLibrary(t, emptyLibrary());
  db.initializeMockData();
  assert.deepEqual(db.getFlows(), []);
  assert.deepEqual(writes, []);

  const original = db.createFlow({ ...sampleFlows[0], status: 'draft' });
  t.mock.method(Date, 'now', () => 0);
  const latest = db.updateFlow(original.id, { name: 'Latest version' }, original.updatedAt);
  assert.ok(latest);
  assert.ok(Date.parse(latest.updatedAt) > Date.parse(original.updatedAt));
  const writeCount = writes.length;
  assert.equal(db.updateFlow(original.id, { name: 'Stale version' }, original.updatedAt), null);
  assert.equal(writes.length, writeCount);
  assert.equal(db.getFlow(original.id)?.name, 'Latest version');
  assert.equal(JSON.parse(db.serializeFlow({ ...original, name: 'Draft' })).name, 'Draft');
  assert.equal(JSON.parse(db.exportFlow(original.id) ?? '').name, 'Latest version');
  assert.equal(writes.length, writeCount);

  assert.equal(db.deleteFlow(original.id), true);
  assert.equal(db.updateFlow(original.id, { name: 'Deleted draft' }, latest.updatedAt), null);
  db.initializeMockData();
  assert.deepEqual(db.getFlows(), []);
});

test('a blocked storage getter allows temporary local work and notifies subscribers', async (t) => {
  const { db, window, writes } = openLibrary(t);
  Object.defineProperty(window, 'localStorage', {
    get() {
      throw new DOMException('blocked', 'SecurityError');
    },
  });
  let notifications = 0;
  const unsubscribe = db.subscribeToLibrary(() => {
    notifications += 1;
  });
  t.after(unsubscribe);

  db.initializeMockData();
  assert.equal(db.getFlows().length, sampleFlows.length);
  const draft = db.createFlow({ ...sampleFlows[0], name: 'Temporary draft' });
  assert.equal(db.getFlow(draft.id)?.name, 'Temporary draft');
  assert.match(db.getStorageWarning() ?? '', /مؤقتة/);
  assert.ok(notifications > 0);
  assert.deepEqual(writes, []);
  await Promise.resolve();
});

test('corrupt storage preserves the original bytes and recovers valid records temporarily', (t) => {
  const corrupted = JSON.stringify([sampleFlows[0], { id: 'partial' }]);
  const { db, entries, writes } = openLibrary(t, {
    [flowsKey]: corrupted,
    [runsKey]: '{malformed',
  });
  db.initializeMockData();
  assert.equal(db.getFlows().length, 1);
  assert.match(db.getStorageWarning() ?? '', /الأصلية/);
  db.updateFlow(sampleFlows[0].id, { name: 'Recovered flow' });
  assert.equal(db.getFlow(sampleFlows[0].id)?.name, 'Recovered flow');
  assert.equal(entries.get(flowsKey), corrupted);
  assert.equal(entries.get(runsKey), '{malformed');
  assert.deepEqual(writes, []);
  assert.equal(db.getLibrarySnapshot(), db.getLibrarySnapshot());
});

test('a failed persistent write retains saved work and accepts later temporary writes', (t) => {
  const { db, entries, localStorage, writes } = openLibrary(t, emptyLibrary());
  const saved = db.createFlow({ ...sampleFlows[0], name: 'Prior saved flow' });
  t.mock.method(localStorage, 'setItem', () => {
    throw new DOMException('quota', 'QuotaExceededError');
  });

  const draft = db.createFlow({ ...sampleFlows[1], name: 'Temporary flow' });
  assert.equal(db.getFlow(saved.id)?.name, 'Prior saved flow');
  assert.equal(db.getFlow(draft.id)?.name, 'Temporary flow');
  assert.ok(db.getStorageWarning());
  assert.deepEqual(
    JSON.parse(entries.get(flowsKey) ?? '').map((flow: { id: string }) => flow.id),
    [saved.id],
  );
  assert.deepEqual(writes, [flowsKey]);
});

test('legacy history is stable, newest first, deduplicated and attached to existing flows', (t) => {
  const flow = sampleFlows[0];
  const oldest = { ...sampleRuns[0], id: 'oldest', createdAt: '2024-01-01T00:00:00.000Z' };
  const newest = { ...oldest, id: 'newest', createdAt: '2024-02-01T00:00:00.000Z' };
  const interrupted = { ...oldest, id: 'interrupted', status: 'running' as const };
  const rawRuns = JSON.stringify([
    oldest,
    { ...newest, createdAt: oldest.createdAt },
    newest,
    interrupted,
    { ...newest, id: 'orphan', flowId: 'removed' },
  ]);
  const { db, entries } = openLibrary(t, {
    [flowsKey]: JSON.stringify([flow]),
    [runsKey]: rawRuns,
  });
  assert.deepEqual(
    db.getRuns().map((run) => run.id),
    ['newest', 'oldest', 'interrupted'],
  );
  assert.equal(db.getRun('interrupted')?.status, 'cancelled');
  assert.equal(entries.get(runsKey), rawRuns);

  assert.equal(db.recordCompletedRun({ ...newest, status: 'failed' }), true);
  assert.equal(db.getRun('newest')?.status, 'failed');
  assert.equal(JSON.parse(entries.get(runsKey) ?? '').length, 3);
  assert.equal(db.deleteFlow(flow.id), true);
  assert.deepEqual(db.getRuns(), []);
});

test('a cycle cannot be imported or started, while editable drafts remain available', async (t) => {
  const { db, executor } = openLibrary(t, emptyLibrary());
  const graph = structuredClone(sampleFlows[1]);
  graph.edges.push({
    id: 'cycle',
    source: 'node-5',
    target: 'node-2',
    sourceHandle: 'output',
    targetHandle: 'input',
  });
  assert.equal(db.importFlow(graph), null);
  const saved = db.createFlow(graph);
  assert.ok(db.getFlow(saved.id));
  const observer = observeRun();
  await assert.rejects(executor.executeMockFlow(saved.id, observer.callbacks), /حلقة/);
  assert.deepEqual(observer.logs, []);
  assert.deepEqual(db.getRuns(), []);
});

test('a cancelled run issues no later callbacks or history writes', async (t) => {
  const { db, executor, writes } = openLibrary(t, emptyLibrary());
  const flow = db.createFlow(sampleFlows[0]);
  const observer = observeRun();
  const controller = new AbortController();
  const pending = executor.executeMockFlow(flow.id, observer.callbacks, controller.signal);
  assert.deepEqual(db.getRuns(), []);
  assert.equal(observer.started.length, 1);
  const logCount = observer.logs.length;
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(observer.logs.length, logCount);
  assert.deepEqual(observer.completed, []);
  assert.equal(observer.isFinished(), false);
  assert.deepEqual(writes, [flowsKey]);

  await assert.rejects(executor.executeMockFlow(flow.id, observer.callbacks, controller.signal), {
    name: 'AbortError',
  });
  assert.equal(observer.logs.length, logCount);
});

test('deleting a workflow during a run prevents an orphaned result', async (t) => {
  const { db, executor } = openLibrary(t, emptyLibrary());
  const flow = db.createFlow(sampleFlows[0]);
  const observer = observeRun();
  const pending = executor.executeMockFlow(flow.id, observer.callbacks);
  assert.equal(db.deleteFlow(flow.id), true);
  await assert.rejects(pending, /حُذف المسار/);
  assert.equal(observer.isFinished(), false);
  assert.deepEqual(db.getRuns(), []);
});

test('simulation persists one finished record and reports the configured preview values', async (t) => {
  const { db, executor, writes } = openLibrary(t, emptyLibrary());
  const graph = structuredClone(sampleFlows[0]);
  const schedule = structuredClone(sampleFlows[1].nodes[0]);
  schedule.data.properties = { schedule: '15 8 * * 1', timezone: 'Asia/Riyadh' };
  graph.nodes[0] = schedule;
  graph.nodes[2].data.properties = { to: 'example@example.test', subject: 'Preview' };
  graph.nodes[3].data.properties = { message: 'Configured log', logLevel: 'warn' };
  const flow = db.createFlow(graph);
  const observer = observeRun();
  const pending = executor.executeMockFlow(flow.id, observer.callbacks);
  assert.deepEqual(db.getRuns(), []);
  const run = await pending;
  assert.equal(observer.isFinished(), true);
  assert.deepEqual(writes, [flowsKey, runsKey]);
  assert.equal(run.status, 'success');
  assert.deepEqual(
    db.getRuns().map((record) => record.id),
    [run.id],
  );
  assert.ok(run.logs.every((log) => log.runId === run.id));
  const output = (id: string) => run.logs.find((log) => log.nodeId === id && log.data !== undefined);
  assert.deepEqual(output('node-1')?.data, schedule.data.properties);
  assert.deepEqual(output('node-3')?.data, graph.nodes[2].data.properties);
  assert.equal(output('node-4')?.level, 'warn');
  assert.match(output('node-4')?.message ?? '', /Configured log/);
});
test('an outdated delete confirmation cannot remove a newer edit or its run history', (t) => {
  const { db } = openLibrary(t);
  db.initializeMockData();
  const old = db.getFlow('flow-welcome-email')!;
  const runs = db.getFlowRuns(old.id);
  const latest = db.updateFlow(old.id, { name: 'Newer' }, old.updatedAt)!;
  assert.equal(db.deleteFlow(old.id, old.updatedAt), false);
  assert.equal(db.getFlow(old.id)?.name, 'Newer');
  assert.deepEqual(db.getFlowRuns(old.id), runs);
  assert.equal(db.deleteFlow(old.id, latest.updatedAt), true);
});
