import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  initialWorkspace,
  reduceWorkspace as update,
  historyLimit,
  preset,
  type Workspace,
} from '../src/lib/fulfillment/session';
const current = (w: Workspace) => w.orders[w.current];
function advance(w: Workspace, n: number) {
  for (let j = 0; j < n; j++) w = update(w, { type: 'advance' });
  return w;
}
test('orders and run results have different counts and scopes', () => {
  const w = initialWorkspace();
  assert.equal(Object.keys(w.orders).length, 12);
  assert.equal(w.history.length, 11);
  assert.equal(
    w.history.reduce((a, r) => a + r.sim.elapsed, 0),
    8370,
  );
  assert.equal(current(w).no, null);
});
test('resuming a carrier retry after switching orders creates one shipping label and one record', () => {
  let w = initialWorkspace();
  w = advance(update(w, { type: 'configure', input: preset(current(w).sim.input, 'fail') }), 4);
  const failed = current(w);
  assert.equal(failed.sim.status, 'failed');
  w = advance(w, 1);
  const paused = current(w);
  assert.equal(paused.sim.status, 'running');
  assert.equal(paused.sim.elapsed, 1200);
  w = update(w, { type: 'open', id: 'ORD-10480' });
  w = advance(w, 2);
  assert.equal(current(w).sim.elapsed, 1410);
  w = update(w, { type: 'open', id: paused.sim.input.id });
  assert.deepEqual(current(w), paused);
  w = advance(w, 1);
  assert.equal(w.history.length, 12);
  assert.equal(w.history[0].no, failed.no);
  assert.equal(w.history[0].sim.elapsed, 1410);
  assert.equal(current(w).sim.remaining, 9);
  assert.equal(current(w).sim.events.filter((e) => e.id === 'reserve').length, 1);
  assert.equal(failed.sim.shipment, null);
});
test('new runs and resets preserve history and cap it at 40 results', () => {
  let w = initialWorkspace();
  for (let j = 0; j < 45; j++) w = advance(update(w, { type: 'restart' }), 5);
  assert.equal(new Set(w.history.map((x) => x.no)).size, historyLimit);
  assert.equal(w.history.length, historyLimit);
  assert.equal(w.history[0].no, 1886);
  assert.equal(update(w, { type: 'reset' }).history, w.history);
  assert.equal(update(w, { type: 'open', id: 'bad' }), w);
});
test('a completed run stays still until a deliberate restart', () => {
  const w = advance(initialWorkspace(), 5);
  assert.equal(update(w, { type: 'advance' }), w);
  const again = update(w, { type: 'restart' });
  assert.equal(current(again).sim.elapsed, 0);
  assert.equal(again.history, w.history);
});
