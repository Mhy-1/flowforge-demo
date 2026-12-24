import { useEffect, useRef, type ReactNode } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { rewind } from '@/lib/fulfillment/engine';
import type { OrderState, RunRecord } from '@/lib/fulfillment/session';
import { amount, describe, duration, product, stepName, type Translate } from './text';
import { Payload, Timeline } from './Bench';
import { Details, IconButton, Mono, Stats, Status } from './parts';

export type Drawer = { type: 'record'; record: RunRecord } | { type: 'event'; index: number };

function Dialog({ children, title, close, t }: { children: ReactNode; title: ReactNode; close: () => void; t: Translate }) {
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
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="drawer">
        <header>
          <h2 id="dialog-title">{title}</h2>
          <IconButton data-act="close" icon={X} title={t('Close', 'إغلاق')} onClick={close} />
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function StudioDialog({
  drawer,
  entry,
  t,
  close,
  open,
}: {
  drawer: Drawer;
  entry: OrderState;
  t: Translate;
  close: () => void;
  open: (id: string) => void;
}) {
  if (drawer.type === 'event') {
    const sim = rewind(entry.sim, drawer.index + 1),
      event = sim.events[drawer.index];
    return (
      <Dialog t={t} close={close} title={stepName(event.id, t)}>
        <div className="line">
          <Status value={event.status} t={t} />
          <Mono>{duration(event.ms)}</Mono>
        </div>
        <p>{describe(event.id, sim, t)}</p>
        <Payload sim={sim} t={t} id={event.id} />
        <p className="quiet">
          {t('The numbers right after this step, at ', 'الأرقام بعد هذه الخطوة مباشرة، عند ')}
          <Mono>{duration(sim.elapsed)}</Mono>
        </p>
        <Stats sim={sim} t={t} />
      </Dialog>
    );
  }
  const { sim, no } = drawer.record,
    input = sim.input;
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
      <div className="line">
        <Status value={sim.status} t={t} />
        <Mono>{duration(sim.elapsed)}</Mono>
      </div>
      <Stats sim={sim} t={t} />
      <Timeline sim={sim} t={t} />
      <Details
        rows={[
          [t('Customer', 'العميل'), input.name],
          [t('Order', 'الطلب'), input.id],
          [t('Product', 'المنتج'), product(input, t)],
          [t('Quantity × price', 'الكمية × السعر'), input.qty + ' × ' + amount(input.price)],
          [t('Subtotal', 'المجموع'), amount(input.qty * input.price)],
          [t('Starting stock', 'المخزون الأولي'), input.stock],
          [t('Shipment', 'الشحنة'), sim.shipment || '—'],
          [t('Receipt', 'الإيصال'), sim.message || '—'],
        ]}
      />
      <button type="button" className="solidButton" data-act={'open:' + input.id} onClick={() => open(input.id)}>
        {t('Open this order', 'فتح هذا الطلب')}
        <ArrowRight size={16} className="flip" />
      </button>
    </Dialog>
  );
}
