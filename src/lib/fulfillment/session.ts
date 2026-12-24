import {
  create,
  next,
  nextStep,
  retry,
  run,
  type Simulation,
  type StepId,
  type OrderInput,
} from './engine';
import { sampleFor, samples } from './orders';

export type Scenario = 'ok' | 'hold' | 'fail';
export type RunRecord = { no: number; sim: Simulation; seed: boolean };
export type OrderState = { sim: Simulation; no: number | null; focus: StepId };
export type Workspace = {
  current: string;
  orders: Record<string, OrderState>;
  history: RunRecord[];
  nextNumber: number;
};
export const historyLimit = 40;
export const complete = (s: Simulation) => s.status === 'done' || s.status === 'backorder';
export const scenario = (i: OrderInput): Scenario =>
  i.qty > i.stock ? 'hold' : i.failure ? 'fail' : 'ok';
export function preset(input: OrderInput, choice: Scenario): OrderInput {
  return {
    ...input,
    failure: choice === 'fail',
    stock:
      choice === 'hold' ? Math.max(0, input.qty - 2) : Math.max(input.qty, sampleFor(input.id).stock),
  };
}

export function initialWorkspace(): Workspace {
  const orders: Workspace['orders'] = {};
  const history: RunRecord[] = [];
  const nextNumber = 1842;
  samples.forEach((order, index) => {
    const sim = index === 0 ? create(order) : run(create(order));
    const no = index === 0 ? null : nextNumber - index;
    const focus = sim.status === 'backorder' ? 'hold' : sim.status === 'failed' ? 'ship' : 'check';
    orders[order.id] = { sim, no, focus };
    if (no !== null) history.push({ no, sim, seed: true });
  });
  return { current: samples[0].id, orders, history, nextNumber };
}

export type Command =
  | { type: 'open'; id: string }
  | { type: 'select'; step: StepId }
  | { type: 'configure'; input: OrderInput; focus?: StepId }
  | { type: 'restore'; entry: OrderState }
  | { type: 'reset' | 'advance' | 'restart' };

export function reduceWorkspace(state: Workspace, command: Command): Workspace {
  const { orders, current } = state;
  const previous = orders[current];
  const { sim } = previous;
  const replace = (entry: OrderState): Workspace => ({
    ...state,
    orders: { ...orders, [current]: entry },
  });
  switch (command.type) {
    case 'open':
      return Object.hasOwn(orders, command.id) ? { ...state, current: command.id } : state;
    case 'select':
      return replace({ ...previous, focus: command.step });
    case 'reset':
      return replace({ sim: create(sampleFor(current)), focus: 'check', no: null });
    case 'restart':
      return replace({ sim: create(sim.input), focus: 'order', no: null });
    case 'restore':
      return command.entry.sim.input.id === current ? replace(command.entry) : state;
    case 'configure': {
      if (command.input.id !== current) return state;
      const input = command.input;
      return replace({
        sim: create({ ...input, failure: input.failure && input.qty <= input.stock }),
        no: null,
        focus: command.focus ?? previous.focus,
      });
    }
    case 'advance': {
      const focus = nextStep(sim);
      if (!focus) return state;
      const updated = sim.status === 'failed' ? retry(sim) : next(sim);
      const entry = { ...previous, focus, sim: updated };
      if (updated.status === 'running') return replace(entry);
      // A retry is part of the same run. Keep its first failure in the event list.
      const no = previous.no ?? state.nextNumber;
      const record = { sim: updated, no, seed: false };
      return {
        ...replace({ ...entry, no }),
        nextNumber: state.nextNumber + Number(previous.no === null),
        history: [record, ...state.history.filter((r) => r.no !== no)].slice(0, historyLimit),
      };
    }
  }
}

type Player = { workspace: Workspace; playing: boolean };
export function studioReducer(
  player: Player,
  command: Command | { type: 'play' } | { type: 'pause' },
): Player {
  if (command.type === 'play' || command.type === 'pause')
    return { ...player, playing: command.type === 'play' };
  const workspace = reduceWorkspace(player.workspace, command);
  const sim = workspace.orders[workspace.current].sim;
  return {
    workspace,
    playing: player.playing && command.type === 'advance' && sim.status === 'running',
  };
}
