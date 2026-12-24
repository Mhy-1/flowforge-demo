const durations = {
  order: 120,
  check: 80,
  reserve: 160,
  ship: 420,
  email: 210,
  hold: 90,
};

export type StepId = keyof typeof durations;

type StepStatus = 'idle' | 'done' | 'skipped' | 'failed';
type RunStatus = 'ready' | 'running' | 'failed' | 'done' | 'backorder';
type Payload = Readonly<Record<string, string | number | boolean>>;

export interface OrderInput {
  readonly id: string;
  readonly name: string;
  readonly city: string;
  readonly qty: number;
  readonly stock: number;
  readonly price: number;
  readonly failure: boolean;
  readonly notify: boolean;
}

export interface Step {
  readonly id: StepId;
  readonly status: StepStatus;
  readonly ms: number;
  readonly input: Payload;
  readonly output: Payload;
}

export interface RunEvent {
  readonly id: StepId;
  readonly status: 'done' | 'failed';
  readonly ms: number;
  readonly attempt: number;
}

export interface Simulation {
  readonly input: OrderInput;
  readonly status: RunStatus;
  readonly steps: readonly Step[];
  readonly events: readonly RunEvent[];
  readonly shipment: string | null;
  readonly message: string | null;
  readonly reserved: number;
  readonly remaining: number;
  readonly attempt: number;
  readonly elapsed: number;
}

export function create({
  id = 'ORD-10482',
  name = 'Olivia Bennett',
  city = 'Austin, TX',
  qty = 3,
  stock = 12,
  price = 125,
  failure = false,
  notify = true,
}: Partial<OrderInput> = {}): Simulation {
  if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
    throw new RangeError('Quantity must be an integer from 1 to 99.');
  }
  if (!Number.isInteger(stock) || stock < 0 || stock > 999) {
    throw new RangeError('Stock must be an integer from 0 to 999.');
  }
  if (!Number.isFinite(price) || price < 0 || !Number.isFinite(qty * price)) {
    throw new RangeError('Price must be a nonnegative number with a finite order total.');
  }

  const stepIds = Object.keys(durations) as StepId[];
  return {
    input: { id, name, city, qty, stock, price, failure, notify },
    status: 'ready',
    steps: stepIds.map((stepId): Step => ({
      id: stepId,
      status: 'idle',
      ms: 0,
      input: stepId === 'order' ? { id, name, qty, price } : {},
      output: {},
    })),
    events: [],
    shipment: null,
    message: null,
    reserved: 0,
    remaining: stock,
    attempt: 1,
    elapsed: 0,
  };
}

export function stepOf(state: Simulation, id: StepId): Step {
  const step = state.steps.find((item) => item.id === id);
  if (!step) throw new RangeError(`Unknown fulfillment step: ${id}`);
  return step;
}

export function nextStep(state: Simulation): StepId | null {
  if (state.status === 'failed') return 'ship';
  if (state.status === 'done' || state.status === 'backorder') return null;
  return state.steps.find((step) => step.status === 'idle')?.id ?? null;
}

export function routeFor(state: Simulation): StepId[] {
  const { qty, stock, notify } = state.input;
  if (qty > stock) return ['order', 'check', 'hold'];
  return ['order', 'check', 'reserve', 'ship', ...(notify ? ['email' as const] : [])];
}

function skip(state: Simulation, ids: readonly StepId[], reason: string): Simulation {
  return {
    ...state,
    steps: state.steps.map((step) =>
      ids.includes(step.id) ? { ...step, status: 'skipped', output: { reason } } : step,
    ),
  };
}

function finish(
  state: Simulation,
  id: StepId,
  input: Payload,
  output: Payload,
  changes: Partial<Pick<Simulation, 'status' | 'shipment' | 'message' | 'reserved' | 'remaining'>> = {},
): Simulation {
  const status = changes.status === 'failed' ? 'failed' : 'done';
  const ms = durations[id];
  return {
    ...state,
    status: 'running',
    ...changes,
    steps: state.steps.map((step) => (step.id === id ? { id, status, ms, input, output } : step)),
    events: [...state.events, { id, status, ms, attempt: state.attempt }],
    elapsed: state.elapsed + ms,
  };
}

function roundTotal(value: number): number {
  const cents = value * 100;
  return cents < Number.MAX_SAFE_INTEGER ? Math.round(cents + cents * Number.EPSILON) / 100 : value;
}

function ship(state: Simulation): Simulation {
  const { id, city, failure, notify } = state.input;
  const input = { id, city, qty: state.reserved };
  if (failure && state.attempt === 1) {
    return finish(
      state,
      'ship',
      input,
      {
        reason: 'The simulated carrier did not create a shipment. Inventory remains reserved for retry.',
      },
      { status: 'failed' },
    );
  }

  const shipment = `SHP-${id.replace(/^ORD-/, '')}`;
  const shipped = finish(
    state,
    'ship',
    input,
    { shipment, city },
    { shipment, status: notify ? 'running' : 'done' },
  );
  return notify ? shipped : skip(shipped, ['email'], 'Shipment notifications are disabled.');
}

export function next(state: Simulation): Simulation {
  if (state.status === 'failed') return state;
  const { id, name, qty, price } = state.input;

  switch (nextStep(state)) {
    case 'order':
      return finish(state, 'order', stepOf(state, 'order').input, {
        id,
        qty,
        total: roundTotal(qty * price),
      });
    case 'check': {
      const inStock = state.remaining >= qty;
      const checked = finish(state, 'check', { qty, stock: state.remaining }, { inStock });
      return inStock
        ? skip(checked, ['hold'], 'Stock is available.')
        : skip(checked, ['reserve', 'ship', 'email'], 'Stock is insufficient.');
    }
    case 'reserve': {
      const remaining = state.remaining - qty;
      return finish(
        state,
        'reserve',
        { id, qty },
        { reserved: qty, remaining },
        { reserved: qty, remaining },
      );
    }
    case 'ship':
      return ship(state);
    case 'email': {
      const { shipment } = state;
      if (shipment === null) return state;
      const message = `MSG-${id.replace(/^ORD-/, '')}`;
      return finish(state, 'email', { name, shipment }, { message }, { message, status: 'done' });
    }
    case 'hold':
      return finish(
        state,
        'hold',
        { id, qty, stock: state.remaining },
        { shortage: qty - state.remaining },
        {
          status: 'backorder',
        },
      );
    default:
      return state;
  }
}

export function run(state: Simulation): Simulation {
  let snapshot = state;
  while (snapshot.status === 'ready' || snapshot.status === 'running') {
    const updated = next(snapshot);
    if (updated === snapshot) break;
    snapshot = updated;
  }
  return snapshot;
}

export function retry(state: Simulation): Simulation {
  return state.status === 'failed' ? ship({ ...state, attempt: state.attempt + 1 }) : state;
}

export function rewind(state: Simulation, count: number): Simulation {
  if (!Number.isInteger(count) || count < 0 || count > state.events.length) {
    throw new RangeError('Event count is outside the recorded history.');
  }
  let snapshot = create(state.input);
  for (const event of state.events.slice(0, count)) {
    snapshot = event.attempt > snapshot.attempt ? retry(snapshot) : next(snapshot);
  }
  return snapshot;
}
