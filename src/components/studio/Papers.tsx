import { useState } from 'react';
import type { Simulation } from '@/lib/fulfillment/engine';
import { sku } from '@/lib/fulfillment/orders';
import { amount, product, receiptNote, type Translate } from './text';
import { Mono } from './parts';

type Props = { sim: Simulation; t: Translate };
const bars = [1, 3, 2, 1, 2, 4, 2, 1, 2, 3, 4, 1, 5];

function Label({ sim: { input, shipment, status }, t }: Props) {
  const code = shipment ?? input.id;
  const stamp = shipment
    ? t('Printed', 'مطبوع')
    : status === 'failed'
      ? t('Not issued', 'لم يصدر')
      : status === 'backorder'
        ? t('On hold', 'قيد الانتظار')
        : t('Draft', 'مسودة');
  return (
    <div className="slip" data-printed={!!shipment || undefined}>
      <div className="slipTop">
        <Mono>{code}</Mono>
        <span>{stamp}</span>
      </div>
      <div className="slipTo">
        <b>
          <bdi>{input.name}</bdi>
        </b>
        <Mono>× {input.qty}</Mono>
        <span>
          <bdi>{input.city}</bdi>
        </span>
        <Mono>{sku(input)}</Mono>
      </div>
      <div className="bars" aria-hidden="true" dir="ltr">
        {Array.from({ length: 64 }, (_, index) => (
          <i key={index} style={{ flex: bars[(index * 7 + code.charCodeAt(index % code.length)) % bars.length] }} />
        ))}
      </div>
      <div className="slipSum">
        <span>{product(input, t)}</span>
        <Mono>{amount(input.qty * input.price)}</Mono>
      </div>
    </div>
  );
}

function Receipt({ sim, t }: Props) {
  const { input, message, shipment } = sim;
  if (!message || !shipment)
    return (
      <div className="noReceipt">
        <b>{t('No receipt', 'لا يوجد إيصال')}</b>
        <p>{receiptNote(sim, t)}</p>
      </div>
    );
  return (
    <div className="slip" data-printed data-receipt>
      <div className="slipTop">
        <Mono>{message}</Mono>
        <span>{t('Preview', 'معاينة')}</span>
      </div>
      <div className="slipTo">
        <b>
          <bdi>{input.name}</bdi>
        </b>
        <Mono>{shipment}</Mono>
        <span>
          <bdi>{input.city}</bdi>
        </span>
        <Mono>{input.id}</Mono>
      </div>
      <div className="slipSum">
        <span>
          {product(input, t)}{' '}
          <Mono>
            {input.qty} × {amount(input.price)}
          </Mono>
        </span>
        <Mono>{amount(input.qty * input.price)}</Mono>
      </div>
      <p>{t('Nothing was sent.', 'لم يُرسل أي بريد.')}</p>
    </div>
  );
}

export function PaperCard({ sim, t }: Props) {
  const [paper, setPaper] = useState<'label' | 'receipt'>('label');
  return (
    <section className="card paperCard" id="papers" aria-label={t('Order papers', 'أوراق الطلب')}>
      <header>
        <div className="tabs">
          {(
            [
              ['label', t('Shipping label', 'ملصق الشحن')],
              ['receipt', t('Receipt', 'الإيصال')],
            ] as const
          ).map(([key, name]) => (
            <button key={key} type="button" data-act={'paper:' + key} aria-pressed={paper === key} onClick={() => setPaper(key)}>
              {name}
              {key === 'receipt' && sim.message && <i aria-hidden="true" />}
            </button>
          ))}
        </div>
      </header>
      {paper === 'label' ? <Label sim={sim} t={t} /> : <Receipt sim={sim} t={t} />}
    </section>
  );
}
