import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Braces,
  ChevronRight,
  CircleCheck,
  CircleX,
  Minus,
  Package,
  Plus,
  SlidersHorizontal,
  Terminal,
  Workflow,
  X,
} from 'lucide-react';
import {
  nextStep,
  retry,
  rewind,
  routeFor,
  run,
  stepOf,
  type OrderInput,
  type StepId,
  type Simulation,
} from '@/lib/fulfillment/engine';
import { type OrderState, type RunRecord } from '@/lib/fulfillment/session';
import {
  amount,
  describe,
  duration,
  eventName,
  product,
  receiptNote,
  stateLabels,
  statusOf,
  stepName,
  type Translate,
} from './text';
import { Details, IconButton, Mark, Mono, Stats, Status } from './parts';

export type Pane = 'data' | 'io' | 'log';
export type Drawer =
  { type: 'record'; record: RunRecord } | { type: 'event'; index: number } | { type: 'settings' };
type Props = {
  entry: OrderState;
  t: Translate;
  playing: boolean;
  change: (input: OrderInput) => void;
  restore: (entry: OrderState) => void;
};
type SimProps = { sim: Simulation; t: Translate };
type NumberKey = 'qty' | 'stock';

function NumberField({ field, entry, playing, change, restore, t }: Props & { field: NumberKey }) {
  const qty = field === 'qty';
  const min = qty ? 1 : 0,
    max = qty ? 99 : 999;
  const label = qty ? t('Order qty', 'الكمية') : t('Starting stock', 'المخزون الأولي');
  const input = entry.sim.input,
    value = input[field];
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const origin = useRef(entry);
  // Each keystroke projects the value from the start of the edit, not the previous digit.
  function edit(el: HTMLInputElement) {
    setDraft(el.value);
    const valid = el.validity.valid;
    setError(!valid);
    const old = origin.current;
    if (!valid || el.valueAsNumber === old.sim.input[field]) restore(old);
    else change({ ...old.sim.input, [field]: el.valueAsNumber });
  }
  return (
    <div className="num">
      <span>{label}</span>
      <div dir="ltr">
        <button
          aria-label={'− ' + label}
          disabled={value <= min || playing}
          onClick={() => change({ ...input, [field]: value - 1 })}
        >
          <Minus size={14} />
        </button>
        <input
          aria-label={label}
          inputMode="numeric"
          type="number"
          min={min}
          max={max}
          required
          step={1}
          aria-invalid={error}
          data-field={field}
          value={draft ?? value}
          disabled={playing}
          onFocus={() => {
            origin.current = entry;
            setError(false);
          }}
          onChange={(e) => edit(e.currentTarget)}
          onBlur={() => {
            setDraft(null);
            setError(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
        <button
          aria-label={'+ ' + label}
          disabled={value >= max || playing}
          onClick={() => change({ ...input, [field]: value + 1 })}
        >
          <Plus size={14} />
        </button>
      </div>
      {error && (
        <small role="alert">
          {t('Whole numbers only', 'أعداد صحيحة فقط')} ·{' '}
          <bdi dir="ltr">
            {min}–{max}
          </bdi>
        </small>
      )}
    </div>
  );
}
function Amounts(props: Props) {
  return (
    <div className="amounts">
      <NumberField {...props} field="qty" />
      <NumberField {...props} field="stock" />
    </div>
  );
}
function Toggle({ field, t, entry, playing, change }: Props & { field: 'failure' | 'notify' }) {
  const i = entry.sim.input,
    failure = field === 'failure',
    short = i.stock < i.qty;
  return (
    <button
      data-act={'toggle:' + field}
      className="toggle"
      role="switch"
      aria-checked={i[field]}
      disabled={playing || (failure && short)}
      onClick={() => change({ ...i, [field]: !i[field] })}
    >
      <div>
        <strong>
          {failure ? t('Carrier outage', 'تعطّل الناقل') : t('Receipt preview', 'معاينة الإيصال')}
        </strong>
        {failure && (
          <small>
            {short
              ? t('Needs enough stock to ship', 'يتطلّب الشحن مخزونًا كافيًا')
              : t('Fail the first attempt only', 'تفشل محاولة الشحن الأولى فقط')}
          </small>
        )}
      </div>
      <span className={'switch ' + (i[field] ? 'on' : '')} />
    </button>
  );
}
function StepControls(props: Props) {
  const {
    t,
    playing,
    entry: { sim, focus: k },
  } = props;
  const i = sim.input;
  const status = playing && k === nextStep(sim) ? 'running' : stepOf(sim, k).status;
  const label =
    status === 'idle'
      ? routeFor(sim).includes(k)
        ? t('Preview', 'معاينة')
        : t('Bypassed', 'خارج المسار')
      : stateLabels(t)[status];
  return (
    <div className="insBody">
      <div className="insTitle">
        <Mark id={k} size={21} />
        <div>
          <h2>{stepName(k, t)}</h2>
          <Status value={status} t={t}>
            {label}
          </Status>
        </div>
      </div>
      {(k === 'check' || k === 'hold') && <Amounts {...props} />}
      {k === 'order' && (
        <Details
          rows={[
            [t('Customer', 'العميل'), i.name],
            [t('Product', 'المنتج'), product(i, t)],
            [t('Unit price', 'سعر الوحدة'), amount(i.price)],
          ]}
        />
      )}
      {k === 'reserve' && <Stats sim={sim} t={t} />}
      {k === 'ship' && <Toggle {...props} field="failure" />}
      {k === 'email' && <Toggle {...props} field="notify" />}
      <div className="insDescription">
        {k === 'check' && (
          <div className="expr" dir="ltr">
            <Braces size={16} />
            stock <em>≥</em> qty
          </div>
        )}
        <p>
          <bdi>{describe(k, sim, t)}</bdi>
        </p>
      </div>
    </div>
  );
}
function Payload({ sim, id, t }: SimProps & { id: StepId }) {
  const preview = stepOf(sim, id).status === 'idle';
  const step = stepOf(preview ? run(sim) : sim, id);
  if (step.status === 'idle') return <p className="waiting">{receiptNote(sim, t)}</p>;
  const tag = preview ? t('Projected', 'متوقّع') : t('Recorded', 'مسجّل');
  return (
    <div className="io">
      {(['input', 'output'] as const).map((k) => (
        <section key={k}>
          <div className="minirow">
            <strong>{k === 'input' ? t('Input', 'المدخلات') : t('Output', 'المخرجات')}</strong>
            <small>{tag}</small>
          </div>
          <pre dir="ltr">{JSON.stringify(step[k], null, 2)}</pre>
        </section>
      ))}
    </div>
  );
}
function Log({ sim, t, inspect }: SimProps & { inspect?: (index: number) => void }) {
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = log.current?.parentElement;
    if (container && inspect) container.scrollTop = container.scrollHeight;
  }, [sim, inspect]);
  if (!sim.events.length)
    return (
      <div className="empty">
        <Workflow size={21} />
        {t('Run the workflow to see the steps here.', 'شغّل المسار لعرض خطوات التنفيذ هنا.')}
      </div>
    );
  // One time scale for the whole route, retry included, so bars stay put while a run advances.
  const planned = run(sim);
  const scale = (planned.status === 'failed' ? run(retry(planned)) : planned).elapsed;
  return (
    <div className="logList" ref={log}>
      {sim.events.map((e, n) => {
        const start = sim.events.slice(0, n).reduce((total, event) => total + event.ms, 0);
        const Sign = e.status === 'failed' ? CircleX : CircleCheck;
        const body = (
          <>
            <Mono>{String(n + 1).padStart(2, '0')}</Mono>
            <Sign size={15} />
            <span className="evName">{eventName(e, t)}</span>
            <span className="track" aria-hidden="true">
              <i
                className={e.id === 'hold' ? 'held' : e.status}
                style={{
                  insetInlineStart: (start / scale) * 100 + '%',
                  width: (e.ms / scale) * 100 + '%',
                }}
              />
            </span>
            <Mono>{duration(e.ms)}</Mono>
          </>
        );
        return inspect ? (
          <button
            className={'ev ' + e.status}
            key={n}
            data-act={'event:' + n}
            onClick={() => inspect(n)}
          >
            {body}
            <ChevronRight size={15} className="flip" />
          </button>
        ) : (
          <div className={'ev ' + e.status} key={n}>
            {body}
          </div>
        );
      })}
    </div>
  );
}
export function Inspector(
  props: Props & { pane: Pane; setPane: (p: Pane) => void; inspect: (index: number) => void },
) {
  const {
    entry: { sim, focus },
    pane,
    setPane,
    t,
    playing,
  } = props;
  const tabs = [
    ['data', t('Step details', 'تفاصيل الخطوة'), SlidersHorizontal],
    ['io', t('Input / Output', 'البيانات'), Braces],
    ['log', t('Run log', 'سجل التنفيذ'), Terminal],
  ] as const;
  return (
    <section className="journal" id="inspector">
      <div className="jhead">
        <div className="tabs">
          {tabs.map(([key, text, Icon]) => (
            <button
              key={key}
              data-act={'pane:' + key}
              aria-pressed={pane === key}
              className={pane === key ? 'active' : ''}
              onClick={() => setPane(key)}
            >
              <Icon size={15} />
              {text}
              {key === 'log' && <bdi>{sim.events.length}</bdi>}
            </button>
          ))}
        </div>
        <span className="sp" />
        <div className="runState" role="status">
          <span className="timeCaption">{t('Simulated', 'زمن المحاكاة')}</span>
          <Status t={t} value={statusOf(sim, playing)} />
          <Mono>{duration(sim.elapsed)}</Mono>
        </div>
        <button
          className="jumpOutput"
          onClick={() => document.getElementById('preview')?.scrollIntoView({ block: 'start' })}
        >
          <Package size={15} />
          {t('View output', 'عرض النتيجة')}
        </button>
      </div>
      <div className="jbody" key={pane === 'io' ? focus : pane} tabIndex={pane === 'io' ? 0 : undefined}>
        {pane === 'data' ? (
          <StepControls {...props} />
        ) : pane === 'io' ? (
          <div className="jio">
            <strong>{stepName(focus, t)}</strong>
            <Payload sim={sim} t={t} id={focus} />
          </div>
        ) : (
          <Log sim={sim} t={t} inspect={props.inspect} />
        )}
      </div>
    </section>
  );
}
function Dialog({
  children,
  title,
  close,
  t,
}: {
  children: ReactNode;
  title: ReactNode;
  close: () => void;
  t: Translate;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = overflow;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      className="cover"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="drawer">
        <div className="dTop">
          <h2 id="dialog-title">{title}</h2>
          <IconButton data-act="close" icon={X} title={t('Close', 'إغلاق')} onClick={close} />
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function InspectorDialog(
  props: Props & { drawer: Drawer; close: () => void; open: (id: string) => void },
) {
  const { drawer, t, entry, close, open } = props;
  if (drawer.type === 'settings')
    return (
      <Dialog close={close} t={t} title={t('Simulation settings', 'إعدادات المحاكاة')}>
        <p>
          <Mono>{entry.sim.input.id}</Mono> · <bdi>{entry.sim.input.name}</bdi>
        </p>
        <Amounts {...props} />
        <Toggle {...props} field="failure" />
        <Toggle {...props} field="notify" />
        <p className="expl">
          {t(
            'Changing an input starts a new simulation. Reload to restore all sample orders. No shipments or emails are sent.',
            'تبدأ محاكاة جديدة عند تغيير المدخلات. تُستعاد الأمثلة عند تحديث الصفحة. لن تُرسل شحنات أو رسائل.',
          )}
        </p>
        <button className="primary full" onClick={close}>
          {t('Done', 'تم')}
        </button>
      </Dialog>
    );
  if (drawer.type === 'event') {
    const s = rewind(entry.sim, drawer.index + 1),
      e = s.events[drawer.index];
    return (
      <Dialog t={t} close={close} title={stepName(e.id, t)}>
        <div className="smallspace">
          <Status value={e.status} t={t} />
          <Mono>{duration(e.ms)}</Mono>
        </div>
        <p>{describe(e.id, s, t)}</p>
        <small>
          {t('Elapsed after event ', 'الوقت بعد الحدث ')}
          {drawer.index + 1} · <Mono>{duration(s.elapsed)}</Mono>
        </small>
        <Payload sim={s} t={t} id={e.id} />
        <Stats sim={s} t={t} />
      </Dialog>
    );
  }
  const { sim: s, no } = drawer.record,
    i = s.input;
  return (
    <Dialog
      t={t}
      close={close}
      title={
        <>
          {t('Run', 'تشغيل')} <Mono>#{no}</Mono>
        </>
      }
    >
      <div className="smallspace">
        <Status value={s.status} t={t} />
        <Mono>{duration(s.elapsed)}</Mono>
      </div>
      <h3>
        <bdi>{i.name}</bdi>
      </h3>
      <Details
        rows={[
          [t('Order', 'الطلب'), i.id],
          [t('Product', 'المنتج'), product(i, t)],
          [t('Quantity × price', 'الكمية × السعر'), i.qty + ' × ' + amount(i.price)],
          [t('Subtotal', 'المجموع'), amount(i.qty * i.price)],
          [t('Starting stock', 'المخزون الأولي'), i.stock],
          [t('Shipment', 'الشحنة'), s.shipment || '—'],
          [t('Receipt', 'الإيصال'), s.message || '—'],
        ]}
      />
      <Stats sim={s} t={t} />
      <Log sim={s} t={t} />
      <p className="expl">
        {t(
          'This record shows the result of a run. The editor opens the current order.',
          'يوثّق السجل نتيجة التشغيل. يفتح المحرر الحالة الحالية للطلب.',
        )}
      </p>
      <button className="primary full" data-act={'open:' + i.id} onClick={() => open(i.id)}>
        {t('Open current order', 'فتح الطلب الحالي')}
        <ArrowRight size={16} className="flip" />
      </button>
    </Dialog>
  );
}
