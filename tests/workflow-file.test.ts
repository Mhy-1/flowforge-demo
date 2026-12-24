import assert from 'node:assert/strict';
import { test } from 'node:test';
import { workflowFile } from '../src/lib/workflow-file';
import { sampleFlows } from '../src/data/mock-flows';

test('the library accepts the exported shape of all example graphs', () => {
  for (const flow of sampleFlows) {
    const exported = JSON.parse(JSON.stringify(flow));
    const parsed = workflowFile.parse(exported);
    assert.equal(parsed.name, flow.name);
    assert.equal(parsed.nodes.length, flow.nodes.length);
    assert.equal(parsed.edges.length, flow.edges.length);
  }
});
test('an incomplete graph cannot become a saved workflow', () => {
  const base = sampleFlows[0];
  for (const value of [
    false,
    {},
    { ...base, name: '   ' },
    { ...base, nodes: [{}] },
    { ...base, nodes: [] },
    { ...base, edges: [...base.edges, base.edges[0]] },
  ]) {
    assert.equal(workflowFile.safeParse(value).success, false);
  }
});

import { planWorkflow } from '../src/lib/plan-workflow';
test('library IF preview runs exactly the selected branch and reaches a shared destination once', () => {
  const flow = structuredClone(sampleFlows[1]);
  assert.deepEqual(
    planWorkflow(flow).map((n) => n.id),
    ['node-1', 'node-2', 'node-3', 'node-4', 'node-5'],
  );
  flow.nodes[3].data.properties.previewBranch = 'false';
  const join = { ...flow.nodes[4], id: 'join' };
  flow.nodes.push(join);
  flow.edges.push(
    ...['node-5', 'node-6'].map((source) => ({
      id: source + '-join',
      target: 'join',
      source,
      sourceHandle: 'output',
      targetHandle: 'input',
    })),
  );
  assert.deepEqual(
    planWorkflow(flow).map((n) => n.id),
    ['node-1', 'node-2', 'node-3', 'node-4', 'node-6', 'join'],
  );
  flow.edges.push({
    id: 'cycle',
    source: 'join',
    target: 'node-2',
    sourceHandle: 'output',
    targetHandle: 'input',
  });
  assert.throws(() => planWorkflow(flow), /حلقة/);
});

test('display fields reject object values while JSON settings remain supported', () => {
  const flow = structuredClone(sampleFlows[0]);
  for (const key of ['method', 'message', 'logLevel', 'url']) {
    const props = flow.nodes[3].data.properties;
    props[key] = { text: 'demo' };
    assert.equal(workflowFile.safeParse(flow).success, false);
    delete props[key];
  }
  flow.nodes[3].data.properties.headers = { header: 'sample' };
  assert.equal(workflowFile.safeParse(flow).success, true);
});

test('previous switch and merge handles migrate on read without mutating the file', () => {
  for (const name of ['switch-node', 'merge-node']) {
    const flow = structuredClone(sampleFlows[1]);
    flow.nodes[3].data.nodeType = name;
    const migrated = workflowFile.parse(flow);
    assert.deepEqual(
      migrated.edges.slice(-2).map((e) => e.sourceHandle),
      ['output', 'output'],
    );
    assert.deepEqual(
      flow.edges.slice(-2).map((e) => e.sourceHandle),
      ['true', 'false'],
    );
  }
});

test('an IF edge must identify which branch it belongs to', () => {
  const flow = structuredClone(sampleFlows[1]);
  flow.edges[3].sourceHandle = 'output';
  assert.equal(workflowFile.safeParse(flow).success, false);
  assert.throws(() => planWorkflow(flow), /منفذ/);
  const missing = JSON.parse(JSON.stringify(flow));
  delete missing.edges[3].sourceHandle;
  assert.equal(workflowFile.safeParse(missing).success, false);
});
