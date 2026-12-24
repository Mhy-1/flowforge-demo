import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  create,
  next,
  nextStep,
  retry,
  rewind,
  routeFor,
  run,
  stepOf,
} from '../src/lib/fulfillment/engine';
import type { OrderInput, RunEvent, Simulation } from '../src/lib/fulfillment/engine';
import { sampleFor, samples, sku } from '../src/lib/fulfillment/orders';

const successRoute = ['order', 'check', 'reserve', 'ship', 'email'];
const successEvents: RunEvent[] = [
  { id: 'order', status: 'done', ms: 120, attempt: 1 },
  { id: 'check', status: 'done', ms: 80, attempt: 1 },
  { id: 'reserve', status: 'done', ms: 160, attempt: 1 },
  { id: 'ship', status: 'done', ms: 420, attempt: 1 },
  { id: 'email', status: 'done', ms: 210, attempt: 1 },
];

function assertStopped(state: Simulation) {
  const snapshot = structuredClone(state);
  assert.equal(next(state), state);
  assert.equal(run(state), state);
  assert.deepEqual(state, snapshot);
}

function assertReplay(final: Simulation, snapshots: readonly Simulation[]) {
  assert.equal(snapshots.length, final.events.length + 1);
  const original = structuredClone(final);

  for (const [count, snapshot] of snapshots.entries()) {
    assert.deepEqual(rewind(final, count), snapshot, `snapshot after ${count} events`);
  }

  assert.deepEqual(final, original);
}

test('creates the ready state with a flat order preview and no sample metadata', () => {
  const expectedInput = {
    id: 'ORD-10482',
    name: 'Olivia Bennett',
    city: 'Austin, TX',
    qty: 3,
    stock: 12,
    price: 125,
    failure: false,
    notify: true,
  };
  const ready = create();

  assert.deepEqual(ready, {
    input: expectedInput,
    status: 'ready',
    steps: [
      {
        id: 'order',
        status: 'idle',
        ms: 0,
        input: { id: 'ORD-10482', name: 'Olivia Bennett', qty: 3, price: 125 },
        output: {},
      },
      { id: 'check', status: 'idle', ms: 0, input: {}, output: {} },
      { id: 'reserve', status: 'idle', ms: 0, input: {}, output: {} },
      { id: 'ship', status: 'idle', ms: 0, input: {}, output: {} },
      { id: 'email', status: 'idle', ms: 0, input: {}, output: {} },
      { id: 'hold', status: 'idle', ms: 0, input: {}, output: {} },
    ],
    events: [],
    shipment: null,
    message: null,
    reserved: 0,
    remaining: 12,
    attempt: 1,
    elapsed: 0,
  });
  assert.deepEqual(create(samples[0]), ready);
  assert.deepEqual(routeFor(ready), successRoute);
  assert.equal(nextStep(ready), 'order');
  assert.equal(retry(ready), ready);
});

test('runs the in-stock route one event at a time and stops after the receipt', () => {
  const ready = create();
  const original = structuredClone(ready);
  const ordered = next(ready);
  const checked = next(ordered);
  const reserved = next(checked);
  const shipped = next(reserved);
  const completed = next(shipped);

  assert.deepEqual(ready, original);
  assert.deepEqual([ready, ordered, checked, reserved, shipped, completed].map(nextStep), [
    'order',
    'check',
    'reserve',
    'ship',
    'email',
    null,
  ]);
  assert.deepEqual(
    [ordered, checked, reserved, shipped, completed].map((state) => state.elapsed),
    [120, 200, 360, 780, 990],
  );
  assert.deepEqual(stepOf(ordered, 'order').output, { id: 'ORD-10482', qty: 3, total: 375 });
  assert.deepEqual(stepOf(checked, 'check').input, { qty: 3, stock: 12 });
  assert.deepEqual(stepOf(checked, 'check').output, { inStock: true });
  assert.deepEqual(stepOf(checked, 'hold'), {
    id: 'hold',
    status: 'skipped',
    ms: 0,
    input: {},
    output: { reason: 'Stock is available.' },
  });
  assert.deepEqual(stepOf(reserved, 'reserve').output, { reserved: 3, remaining: 9 });
  assert.deepEqual(stepOf(shipped, 'ship').output, { shipment: 'SHP-10482', city: 'Austin, TX' });
  assert.equal(shipped.status, 'running');
  assert.equal(shipped.message, null);
  assert.deepEqual(stepOf(completed, 'email').input, { name: 'Olivia Bennett', shipment: 'SHP-10482' });
  assert.deepEqual(stepOf(completed, 'email').output, { message: 'MSG-10482' });
  assert.deepEqual(completed.events, successEvents);
  assert.equal(completed.status, 'done');
  assert.equal(completed.reserved, 3);
  assert.equal(completed.remaining, 9);
  assert.equal(completed.shipment, 'SHP-10482');
  assert.equal(completed.message, 'MSG-10482');
  assert.deepEqual(run(ready), completed);
  assert.deepEqual(run(checked), completed);
  assertStopped(completed);
  assert.equal(retry(completed), completed);
  assertReplay(completed, [ready, ordered, checked, reserved, shipped, completed]);
});

test('keeps the reservation on carrier failure and retries only shipment', () => {
  const ready = create({ failure: true });
  const ordered = next(ready);
  const checked = next(ordered);
  const reserved = next(checked);
  const failed = next(reserved);

  assert.deepEqual(routeFor(ready), successRoute);
  assert.deepEqual(routeFor(failed), successRoute);
  assert.deepEqual(run(ready), failed);
  assert.equal(retry(reserved), reserved);
  assert.equal(failed.status, 'failed');
  assert.equal(nextStep(failed), 'ship');
  assert.equal(failed.attempt, 1);
  assert.equal(failed.elapsed, 780);
  assert.equal(failed.reserved, 3);
  assert.equal(failed.remaining, 9);
  assert.equal(failed.shipment, null);
  assert.equal(failed.message, null);
  assert.deepEqual(stepOf(failed, 'ship'), {
    id: 'ship',
    status: 'failed',
    ms: 420,
    input: { id: 'ORD-10482', city: 'Austin, TX', qty: 3 },
    output: {
      reason: 'The simulated carrier did not create a shipment. Inventory remains reserved for retry.',
    },
  });
  assert.equal(stepOf(failed, 'email').status, 'idle');
  assertStopped(failed);

  const failureSnapshot = structuredClone(failed);
  const retried = retry(failed);
  const completed = next(retried);
  assert.deepEqual(failed, failureSnapshot);
  assert.equal(retried.attempt, 2);
  assert.equal(retried.elapsed, 1200);
  assert.equal(retried.status, 'running');
  assert.equal(nextStep(retried), 'email');
  assert.equal(retried.shipment, 'SHP-10482');
  assert.equal(retried.message, null);
  assert.equal(retried.reserved, 3);
  assert.equal(retried.remaining, 9);
  assert.deepEqual(stepOf(retried, 'reserve'), stepOf(reserved, 'reserve'));
  assert.equal(retry(retried), retried);
  assert.deepEqual(retried.events, [
    ...successEvents.slice(0, 3),
    { id: 'ship', status: 'failed', ms: 420, attempt: 1 },
    { id: 'ship', status: 'done', ms: 420, attempt: 2 },
  ]);
  assert.equal(completed.status, 'done');
  assert.equal(completed.elapsed, 1410);
  assert.equal(completed.message, 'MSG-10482');
  assert.deepEqual(completed.events, [
    ...retried.events,
    { id: 'email', status: 'done', ms: 210, attempt: 2 },
  ]);
  assertReplay(completed, [ready, ordered, checked, reserved, failed, retried, completed]);
});

test('takes the backorder route before carrier or receipt processing when stock is short', () => {
  const ready = create({ qty: 6, stock: 2, failure: true });
  const ordered = next(ready);
  const checked = next(ordered);
  const held = next(checked);

  assert.deepEqual(routeFor(ready), ['order', 'check', 'hold']);
  assert.equal(nextStep(checked), 'hold');
  assert.deepEqual(stepOf(checked, 'check').output, { inStock: false });
  for (const id of ['reserve', 'ship', 'email'] as const) {
    assert.deepEqual(stepOf(checked, id), {
      id,
      status: 'skipped',
      ms: 0,
      input: {},
      output: { reason: 'Stock is insufficient.' },
    });
  }
  assert.equal(held.status, 'backorder');
  assert.equal(nextStep(held), null);
  assert.equal(held.attempt, 1);
  assert.equal(held.elapsed, 290);
  assert.equal(held.reserved, 0);
  assert.equal(held.remaining, 2);
  assert.equal(held.shipment, null);
  assert.equal(held.message, null);
  assert.deepEqual(stepOf(held, 'hold').input, { id: 'ORD-10482', qty: 6, stock: 2 });
  assert.deepEqual(stepOf(held, 'hold').output, { shortage: 4 });
  assert.deepEqual(held.events, [
    ...successEvents.slice(0, 2),
    { id: 'hold', status: 'done', ms: 90, attempt: 1 },
  ]);
  assert.deepEqual(run(ready), held);
  assertStopped(held);
  assert.equal(retry(held), held);
  assertReplay(held, [ready, ordered, checked, held]);
});

test('skips the receipt and its duration on initial and retried shipments when disabled', () => {
  for (const failure of [false, true]) {
    const ready = create({ notify: false, failure });
    const beforeRetry = run(ready);
    const completed = failure ? retry(beforeRetry) : beforeRetry;
    const expectedEvents = failure
      ? [
          ...successEvents.slice(0, 3),
          { id: 'ship', status: 'failed', ms: 420, attempt: 1 },
          { id: 'ship', status: 'done', ms: 420, attempt: 2 },
        ]
      : successEvents.slice(0, 4);

    assert.deepEqual(routeFor(ready), ['order', 'check', 'reserve', 'ship']);
    assert.equal(completed.status, 'done');
    assert.equal(nextStep(completed), null);
    assert.equal(completed.elapsed, failure ? 1200 : 780);
    assert.equal(completed.shipment, 'SHP-10482');
    assert.equal(completed.message, null);
    assert.deepEqual(stepOf(completed, 'email'), {
      id: 'email',
      status: 'skipped',
      ms: 0,
      input: {},
      output: { reason: 'Shipment notifications are disabled.' },
    });
    assert.deepEqual(completed.events, expectedEvents);
    assertStopped(completed);
  }
});

test('accepts the numeric endpoints and treats exact stock as sufficient', () => {
  const exact = run(create({ qty: 99, stock: 99, price: 0 }));
  const empty = run(create({ qty: 1, stock: 0 }));
  const full = run(create({ qty: 1, stock: 999, price: 1.005 }));

  assert.equal(exact.status, 'done');
  assert.equal(exact.reserved, 99);
  assert.equal(exact.remaining, 0);
  assert.equal(stepOf(exact, 'order').output.total, 0);
  assert.equal(empty.status, 'backorder');
  assert.equal(stepOf(empty, 'hold').output.shortage, 1);
  assert.equal(full.remaining, 998);
  assert.equal(stepOf(full, 'order').output.total, 1.01);
  const largestFiniteOrder = next(create({ qty: 1, price: Number.MAX_VALUE }));
  assert.equal(stepOf(largestFiniteOrder, 'order').output.total, Number.MAX_VALUE);
});

test('rejects invalid quantities, stock, prices, overflow, and replay counts', () => {
  const invalidInputs: Partial<OrderInput>[] = [
    { qty: 0 },
    { qty: 100 },
    { qty: 1.5 },
    { qty: NaN },
    { qty: Infinity },
    { stock: -1 },
    { stock: 1000 },
    { stock: 0.5 },
    { stock: NaN },
    { stock: Infinity },
    { price: -1 },
    { price: NaN },
    { price: Infinity },
    { qty: 2, price: Number.MAX_VALUE },
  ];
  for (const input of invalidInputs) {
    const fields = Object.entries(input)
      .map(([key, value]) => `${key}=${value}`)
      .join(', ');
    assert.throws(() => create(input), RangeError, `invalid input ${fields}`);
  }

  const ready = create();
  const completed = run(ready);
  assert.deepEqual(rewind(ready, 0), ready);
  assert.throws(() => rewind(ready, 1), RangeError);
  for (const count of [-1, 0.5, NaN, Infinity, completed.events.length + 1]) {
    assert.throws(() => rewind(completed, count), RangeError, `invalid count ${count}`);
  }
});

test('preserves all twelve approved orders, SKU mappings, outcomes, and durations', () => {
  const expected = [
    ['10482', 'Olivia Bennett', 'Austin, TX', 3, 12, 125, 'headphones', false, 'AU-750', 'done', 990],
    ['10481', 'James Wilson', 'Denver, CO', 6, 2, 68, 'hub', false, 'IO-406', 'backorder', 290],
    ['10480', 'Ava Thompson', 'Portland, OR', 2, 9, 95, 'speaker', true, 'AU-220', 'failed', 780],
    ['10479', 'Ethan Brooks', 'Seattle, WA', 1, 14, 125, 'headphones', false, 'AU-750', 'done', 990],
    ['10478', 'Amelia Carter', 'Chicago, IL', 4, 4, 68, 'hub', false, 'IO-406', 'done', 990],
    ['10477', 'Noah Miller', 'Brooklyn, NY', 5, 2, 95, 'speaker', false, 'AU-220', 'backorder', 290],
    ['10476', 'Ella Reed', 'Boston, MA', 2, 11, 125, 'headphones', false, 'AU-750', 'done', 990],
    ['10475', 'Luca Parker', 'Austin, TX', 1, 8, 68, 'hub', true, 'IO-406', 'failed', 780],
    ['10474', 'Harper Collins', 'Nashville, TN', 4, 18, 95, 'speaker', false, 'AU-220', 'done', 990],
    ['10473', 'Zoe Patel', 'Miami, FL', 3, 1, 125, 'headphones', false, 'AU-750', 'backorder', 290],
    ['10472', 'Mason Chen', 'San Diego, CA', 1, 5, 95, 'speaker', false, 'AU-220', 'done', 990],
    ['10471', 'Grace Rivera', 'Dallas, TX', 2, 7, 125, 'headphones', false, 'AU-750', 'done', 990],
  ] as const;

  assert.deepEqual(
    samples.map(({ id }) => id),
    expected.map(([suffix]) => `ORD-${suffix}`),
  );
  for (const [index, row] of expected.entries()) {
    const [suffix, name, city, qty, stock, price, product, failure, code, status, elapsed] = row;
    const id = `ORD-${suffix}`;
    const sample = samples[index];
    assert.deepEqual(sample, { id, name, city, qty, stock, price, product, failure, notify: true });
    assert.deepEqual(sampleFor(id), sample);
    const ready = create(sample);
    assert.equal(sku(ready.input), code);
    const final = run(ready);
    assert.equal(final.status, status, id);
    assert.equal(final.elapsed, elapsed, id);
  }
  assert.throws(() => sampleFor('ORD-00000'));
});
