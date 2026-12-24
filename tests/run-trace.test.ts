import assert from 'node:assert/strict';
import test from 'node:test';
import { failedStep, linksTaken } from '../src/lib/run-trace';
import { sampleRuns } from '../src/data/mock-runs';
import { sampleFlows } from '../src/data/mock-flows';
import { normalizeHandles } from '../src/lib/workflow-file';
import type { FlowEdge } from '../src/types';

const link = (source: string, target: string, sourceHandle = 'output'): FlowEdge => ({
  id: source + sourceHandle + target,
  source,
  sourceHandle,
  target,
  targetHandle: 'input',
});

test('a condition tapes only the branch it took, even when both branches meet again', () => {
  const edges = [link('if', 'a', 'true'), link('a', 'end'), link('if', 'end', 'false')];
  const logs = [{ nodeId: 'if', data: { result: true, branch: 'true' } }, { nodeId: 'a' }, { nodeId: 'end' }];
  assert.deepEqual([...linksTaken(edges, logs)], ['iftruea', 'aoutputend']);
});
test('a link to a step that never ran stays bare', () => {
  assert.equal(linksTaken([link('a', 'b')], [{ nodeId: 'a' }]).size, 0);
});
test('the failed step is the one that failed, not the closing line of the log', () => {
  const failed = sampleRuns.find((run) => run.status === 'failed')!;
  assert.equal(failed.logs.at(-1)!.level, 'error');
  assert.equal(failedStep(failed), 'node-2');
  assert.equal(failedStep({ ...failed, status: 'success' }), undefined);
});
test('links of an older switch step count once their handles are read the new way', () => {
  const flow = structuredClone(sampleFlows.find((f) => f.id === 'flow-data-sync')!);
  flow.nodes[3].data.nodeType = 'switch-node';
  const logs = flow.nodes.map(({ id }) => ({ nodeId: id, data: id === 'node-4' ? { branch: 'output' } : undefined }));
  assert.equal(linksTaken(normalizeHandles(flow.nodes, flow.edges), logs).size, 5);
});
test('sample runs record the branch they took', () => {
  const run = sampleRuns.find((r) => r.flowId === 'flow-data-sync' && r.status === 'success')!;
  const { edges } = sampleFlows.find((flow) => flow.id === run.flowId)!;
  assert.deepEqual(
    edges.filter((edge) => !run.taken!.includes(edge.id)).map((edge) => edge.sourceHandle),
    ['false'],
  );
});
