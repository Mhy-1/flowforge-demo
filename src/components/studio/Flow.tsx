import { Boxes, Check, Clock3, Mail, RotateCw, ScanSearch, ShoppingBag, Truck, X, type LucideIcon } from 'lucide-react';
import { nextStep, routeFor, stepOf, type Simulation, type StepId } from '@/lib/fulfillment/engine';
import { brief, duration, stateLabels, stepName, type Translate } from './text';
import { keepInvalidField } from './Fields';
import { Mono } from './parts';

const icons: Record<StepId, LucideIcon> = {
  order: ShoppingBag,
  check: ScanSearch,
  reserve: Boxes,
  ship: Truck,
  email: Mail,
  hold: Clock3,
};
const line: StepId[] = ['order', 'check', 'reserve', 'ship', 'email', 'hold'];
/** Short of stock, the next step is Backorder. A reader and a phone meet it right after the check. */
const shortLine: StepId[] = ['order', 'check', 'hold', 'reserve', 'ship', 'email'];
/** The step each stretch of tape leads to. Stock check has two ways out. */
const leads: Partial<Record<StepId, StepId[]>> = {
  order: ['check'],
  check: ['reserve', 'hold'],
  reserve: ['ship'],
  ship: ['email'],
};

type Props = {
  sim: Simulation;
  t: Translate;
  rtl: boolean;
  playing: boolean;
  focus: StepId;
  select: (step: StepId) => void;
  retry: () => void;
};

/**
 * The run is a strip of tape. It is laid from step to step, tears where the carrier
 * fails, and goes on from the tear when shipping is retried. What is already stuck
 * down is never laid again, which is exactly what the engine promises about stock.
 */
export function Flow({ sim, t, rtl, playing, focus, select, retry }: Props) {
  const route = routeFor(sim);
  const upNext = playing ? nextStep(sim) : null;
  const stateOf = (step: StepId) => (upNext === step ? 'running' : stepOf(sim, step).status);

  return (
    <ol className="flow" aria-label={t('Order workflow', 'مسار الطلب')}>
      {(route.includes('hold') ? shortLine : line).map((step) => {
        const Icon = icons[step];
        const state = stateOf(step);
        const onRoute = route.includes(step);
        const title = stepName(step, t);
        const summary = brief(step, sim, t);
        return (
          <li key={step} className="station" data-step={step} data-state={state} data-route={onRoute || undefined}>
            {leads[step]?.map((next) => {
              const arrived = stateOf(next);
              const onHold = next === 'reserve' && ['done', 'running'].includes(stateOf('hold'));
              const laid = onHold ? 'half' : arrived === 'done' || arrived === 'running' ? 'full' : arrived === 'failed' ? 'torn' : 'none';
              return (
                <span key={next} className="lane" data-to={next} data-laid={laid} data-route={route.includes(next) || undefined} aria-hidden="true">
                  <span className="tape">
                    <span dir={rtl ? 'rtl' : 'ltr'}>
                      <b>FLOWFORGE</b> <i>{rtl ? '←' : '→'}</i>
                    </span>
                  </span>
                  {step === 'check' && <em>{next === 'hold' ? t('short', 'ناقص') : t('enough', 'يكفي')}</em>}
                </span>
              );
            })}
            <button
              type="button"
              data-act={'node:' + step}
              aria-pressed={focus === step}
              aria-label={`${title} · ${summary} · ${onRoute ? stateLabels(t)[state] : t('Bypassed', 'خارج المسار')}`}
              onClick={() => select(step)}
            >
              <span className="tile">
                <Icon size={24} strokeWidth={1.75} />
                {(state === 'done' || state === 'failed') && (
                  <i className="seal">{state === 'done' ? <Check size={12} strokeWidth={3} /> : <X size={12} strokeWidth={3} />}</i>
                )}
              </span>
              <span className="words">
                <b>{title}</b>
                <small>
                  <bdi dir={step === 'check' ? 'ltr' : 'auto'}>{summary}</bdi>
                </small>
                <small>{state === 'done' || state === 'failed' ? <Mono>{duration(stepOf(sim, step).ms)}</Mono> : '\u00a0'}</small>
              </span>
            </button>
            {step === 'ship' && state === 'failed' && (
              <button type="button" className="again" data-act="retry" onPointerDown={keepInvalidField} onClick={retry}>
                <RotateCw size={14} strokeWidth={2.4} />
                {t('Retry shipping', 'إعادة المحاولة')}
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
