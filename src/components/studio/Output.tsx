import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  Info,
  Mail,
  MailCheck,
  Package,
  ScanBarcode,
} from 'lucide-react';
import type { Simulation } from '@/lib/fulfillment/engine';
import { amount, product, receiptNote, message, statusOf, type Translate } from './text';
import { Details, Mono, Stats, Status } from './parts';
import { sku } from '@/lib/fulfillment/orders';
import { ParcelArt } from './ParcelArt';

export type OutputMode = 'parcel' | 'receipt';
type Props = { sim: Simulation; t: Translate };
function LineItem({ sim: { input: i }, t }: Props) {
  return (
    <div className="lineItem">
      <div>
        {product(i, t)}
        <small>
          <bdi dir="ltr">
            {sku(i)} · {i.qty} × {amount(i.price)}
          </bdi>
        </small>
      </div>
      <strong>
        <bdi dir="ltr">{amount(i.qty * i.price)}</bdi>
      </strong>
    </div>
  );
}
function Slip({ sim, t }: Props) {
  const { input: i, shipment, status } = sim;
  const code = shipment || i.id;
  const stamp = shipment
    ? t('Label ready', 'الملصق جاهز')
    : status === 'failed'
      ? t('No label', 'تعذّر الإصدار')
      : status === 'backorder'
        ? t('On hold', 'قيد الانتظار')
        : t('Draft', 'مسودة');
  const weights = [1, 3, 2, 1, 2, 4, 2, 1, 2, 3, 4, 1, 5];
  return (
    <div className={'slip ' + (shipment ? 'printed' : 'draft')}>
      <div className="slipHead">
        <ScanBarcode size={20} />
        <Mono>{code}</Mono>
        <span className="sp" />
        <b className={shipment ? 'sent' : status}>{stamp}</b>
      </div>
      <div className="address">
        <div>
          <small>{t('Deliver to', 'التوصيل إلى')}</small>
          <strong>
            <bdi>{i.name}</bdi>
          </strong>
          <span>
            <bdi>{i.city}</bdi>
          </span>
        </div>
        <div>
          <small>{t('Qty', 'الكمية')}</small>
          <Mono>× {i.qty}</Mono>
        </div>
      </div>
      <LineItem sim={sim} t={t} />
      <div className="barcode" aria-hidden="true" dir="ltr">
        {Array.from({ length: 81 }, (_, k) => (
          <i
            key={k}
            style={{ flex: weights[(k * 7 + code.charCodeAt(k % code.length)) % weights.length] }}
          />
        ))}
      </div>
    </div>
  );
}
function Receipt({ sim, t }: Props) {
  const { input: i, message, shipment } = sim;
  if (!message || !shipment)
    return (
      <div className="mailEmpty">
        <Mail size={32} />
        <h3>{t('No receipt', 'لا يوجد إيصال')}</h3>
        <p>{receiptNote(sim, t)}</p>
        <Mono>{i.id}</Mono>
      </div>
    );
  return (
    <section className="mail">
      <div className="row">
        <MailCheck size={21} />
        <Mono>{message}</Mono>
      </div>
      <h2>{t('Order receipt', 'إيصال الطلب')}</h2>
      <p>
        {t('Prepared for ', 'أُعِدّ لـ ')}
        <bdi>{i.name}</bdi>
      </p>
      <Details
        rows={[
          [t('Order', 'الطلب'), i.id],
          [t('Shipment', 'الشحنة'), shipment],
          [t('Destination', 'الوجهة'), i.city],
        ]}
      />
      <LineItem sim={sim} t={t} />
      <p>{t('Email preview only. Nothing was sent.', 'هذه معاينة فقط. لم يُرسل أي بريد.')}</p>
    </section>
  );
}
type OutputProps = Props &
  (
    | { open: () => void; mode?: never; setMode?: never }
    | { open?: never; mode: OutputMode; setMode: (mode: OutputMode) => void }
  );
export function Output({ sim, t, open, mode, setMode }: OutputProps) {
  const NoteIcon =
    sim.status === 'failed'
      ? CircleAlert
      : sim.status === 'backorder'
        ? Clock3
        : sim.status === 'done'
          ? CircleCheck
          : Info;
  return (
    <aside className="output" id="preview" aria-label={t('Order output', 'نتيجة الطلب')}>
      {open ? (
        <div className="row asideTop">
          <Mono>{sim.input.id}</Mono>
          <div className="sp" />
          <Status value={statusOf(sim)} t={t} />
        </div>
      ) : (
        <div className="outputBar">
          <button
            data-act="proof:parcel"
            aria-pressed={mode === 'parcel'}
            className={mode === 'parcel' ? 'active' : ''}
            onClick={() => setMode('parcel')}
          >
            <Package size={17} />
            {t('Shipment', 'الشحنة')}
          </button>
          <button
            data-act="proof:receipt"
            aria-pressed={mode === 'receipt'}
            className={mode === 'receipt' ? 'active' : ''}
            onClick={() => setMode('receipt')}
          >
            <Mail size={17} />
            {t('Receipt', 'الإيصال')}
            {sim.message && <i />}
          </button>
        </div>
      )}
      <div className="outputCenter">
        {mode === 'receipt' ? (
          <Receipt sim={sim} t={t} />
        ) : (
          <>
            <div className="art">
              <ParcelArt sim={sim} />
            </div>
            <Slip sim={sim} t={t} />
          </>
        )}
      </div>
      <div className="outputFoot">
        <div className={'note ' + sim.status}>
          <NoteIcon size={17} />
          <span>{message(sim, t)}</span>
        </div>
        <Stats sim={sim} t={t} />
        {open && (
          <button className="primary full" data-act={'open:' + sim.input.id} onClick={open}>
            {t('Open in editor', 'فتح في المحرر')}
            <ArrowRight size={17} className="flip" />
          </button>
        )}
      </div>
    </aside>
  );
}
