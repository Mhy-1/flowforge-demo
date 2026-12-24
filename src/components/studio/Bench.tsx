import { ChevronRight } from 'lucide-react';
import { nextStep, retry, routeFor, run, stepOf, type Simulation, type StepId } from '@/lib/fulfillment/engine';
import { amount, describe, duration, eventName, product, receiptNote, stateLabels, statusOf, stepName, type Translate } from './text';
import { Toggle, type FieldProps } from './Fields';
import { Details, Mono, Status } from './parts';

type SimProps = { sim: Simulation; t: Translate };

export function Payload({ sim, id, t }: SimProps & { id: StepId }) {
  const preview = stepOf(sim, id).status === 'idle';
  const step = stepOf(preview ? run(sim) : sim, id);
  if (step.status === 'idle') return <p className="quiet">{receiptNote(sim, t)}</p>;
  return (
    <div className="payload" data-projected={preview || undefined}>
      {(['input', 'output'] as const).map((side) => (
        <section key={side}>
          <h4>
            {side === 'input' ? t('Input', 'المدخلات') : t('Output', 'المخرجات')}
            <small>{preview ? t('Projected', 'متوقّع') : t('Recorded', 'مسجّل')}</small>
          </h4>
          <pre dir="ltr" tabIndex={0}>
            {JSON.stringify(step[side], null, 2)}
          </pre>
        </section>
      ))}
    </div>
  );
}

/** Every attempt on one scale, retry included, so the bars stay put while a run advances. */
export function Timeline({ sim, t, inspect }: SimProps & { inspect?: (index: number) => void }) {
  if (!sim.events.length)
    return <p className="quiet">{t('Run the order to see every step here, on one time scale.', 'شغّل الطلب لتظهر كل خطوة هنا على مقياس زمني واحد.')}</p>;
  const planned = run(sim);
  const scale = (planned.status === 'failed' ? run(retry(planned)) : planned).elapsed;
  return (
    <div className="timeline">
      {sim.events.map((event, index) => {
        const start = sim.events.slice(0, index).reduce((total, { ms }) => total + ms, 0);
        const row = (
          <>
            <span className="eventName">{eventName(event, t)}</span>
            <span className="track" aria-hidden="true">
              <i
                className={event.id === 'hold' ? 'held' : event.status}
                style={{ insetInlineStart: (start / scale) * 100 + '%', width: (event.ms / scale) * 100 + '%' }}
              />
            </span>
            <Mono>{duration(event.ms)}</Mono>
          </>
        );
        return inspect ? (
          <button type="button" className={'event ' + event.status} key={index} data-act={'event:' + index} onClick={() => inspect(index)}>
            {row}
            <ChevronRight size={15} className="flip" />
          </button>
        ) : (
          <div className={'event ' + event.status} key={index}>
            {row}
          </div>
        );
      })}
    </div>
  );
}

export function RunCard({ sim, t, playing, inspect }: SimProps & { playing: boolean; inspect: (index: number) => void }) {
  return (
    <section className="card runCard" aria-labelledby="run-title">
      <header>
        <h2 id="run-title">{t('Run log', 'سجل التنفيذ')}</h2>
        <span className="runState">
          <Status t={t} value={statusOf(sim, playing)} />
          <Mono>{duration(sim.elapsed)}</Mono>
        </span>
      </header>
      <Timeline sim={sim} t={t} inspect={inspect} />
    </section>
  );
}

export function StepCard(props: FieldProps) {
  const {
    t,
    playing,
    entry: { sim, focus: step },
  } = props;
  const status = playing && step === nextStep(sim) ? 'running' : stepOf(sim, step).status;
  const label =
    status === 'idle'
      ? routeFor(sim).includes(step)
        ? t('Not run yet', 'لم تُنفّذ بعد')
        : t('Bypassed', 'خارج المسار')
      : stateLabels(t)[status];
  return (
    <section className="card stepCard" id="step" aria-labelledby="step-title">
      <header>
        <h2 id="step-title">{stepName(step, t)}</h2>
        <Status value={status} t={t}>
          {label}
        </Status>
      </header>
      <p>
        <bdi>{describe(step, sim, t)}</bdi>
      </p>
      {step === 'order' && (
        <Details
          rows={[
            [t('Customer', 'العميل'), sim.input.name],
            [t('Product', 'المنتج'), product(sim.input, t)],
            [t('Unit price', 'سعر الوحدة'), amount(sim.input.price)],
          ]}
        />
      )}
      {step === 'ship' && <Toggle {...props} field="failure" />}
      {step === 'email' && <Toggle {...props} field="notify" />}
      <Payload sim={sim} t={t} id={step} />
    </section>
  );
}
