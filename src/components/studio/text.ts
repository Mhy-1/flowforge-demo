import {
  stepOf,
  type StepId,
  type Simulation,
  type RunEvent,
  type OrderInput,
} from '@/lib/fulfillment/engine';
import { sampleFor } from '@/lib/fulfillment/orders';

export type Language = 'en' | 'ar';
export type Translate = (english: string, arabic: string) => string;
export const translate =
  (lang: Language): Translate =>
  (english, arabic) =>
    lang === 'ar' ? arabic : english;
export const amount = (value: number) =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export const duration = (value: number) => value.toLocaleString('en-US') + ' ms';
export const product = (i: OrderInput, t: Translate) =>
  ({
    headphones: t('Studio headphones', 'سماعات استوديو'),
    hub: t('USB-C hub', 'موزّع USB-C'),
    speaker: t('Desk speaker', 'مكبّر صوت مكتبي'),
  })[sampleFor(i.id).product];
export const sequence: StepId[] = ['order', 'check', 'reserve', 'ship', 'email', 'hold'];
export function stepName(k: StepId, t: Translate) {
  return {
    order: t('New order', 'طلب جديد'),
    check: t('Stock check', 'فحص المخزون'),
    reserve: t('Reserve stock', 'حجز الكمية'),
    ship: t('Create shipment', 'إنشاء شحنة'),
    email: t('Receipt preview', 'معاينة الإيصال'),
    hold: t('Backorder', 'انتظار التوريد'),
  }[k];
}
export const stateLabels = (t: Translate) => ({
  ready: t('Ready', 'جاهز'),
  running: t('Running', 'قيد التشغيل'),
  failed: t('Carrier error', 'تعذّر الشحن'),
  done: t('Completed', 'مكتمل'),
  backorder: t('On hold', 'انتظار التوريد'),
  skipped: t('Skipped', 'تم التجاوز'),
  idle: t('Waiting', 'بانتظار التنفيذ'),
  paused: t('Paused', 'متوقف مؤقتًا'),
});
export const statusOf = (s: Simulation, playing = false) =>
  playing ? 'running' : s.status === 'running' ? 'paused' : s.status;
const units = (n: number) => n + (n === 1 ? ' unit' : ' units');
export function eventName(e: RunEvent, t: Translate) {
  if (e.status === 'failed') return t('Carrier unavailable', 'الناقل غير متاح');
  return {
    order: t('Order accepted', 'استلام الطلب'),
    check: t('Stock checked', 'فحص المخزون'),
    reserve: t('Stock reserved', 'حجز المخزون'),
    ship:
      e.attempt === 2
        ? t('Shipment created on retry', 'نجحت إعادة محاولة الشحن')
        : t('Shipment created', 'إنشاء الشحنة'),
    email: t('Receipt preview ready', 'تجهيز الإيصال'),
    hold: t('Backorder queued', 'إضافة إلى الانتظار'),
  }[e.id];
}
export function brief(k: StepId, s: Simulation, t: Translate) {
  const i = s.input,
    z = stepOf(s, k),
    short = i.qty - i.stock;
  if (z.status === 'failed') return t('Carrier offline', 'الناقل غير متاح');
  if (z.status === 'skipped') return t('Skipped', 'تم التجاوز');
  return {
    order: i.id,
    check: i.stock + (short > 0 ? ' < ' : ' ≥ ') + i.qty,
    reserve:
      z.status === 'done'
        ? t(s.remaining + ' left', 'المتبقي ' + s.remaining)
        : t(units(i.qty), 'الكمية ' + i.qty),
    ship: s.shipment || i.city,
    email: s.message || (i.notify ? t('Email draft', 'مسودة بريد') : t('Disabled', 'معطّل')),
    hold:
      short > 0 ? t('Short by ' + short, 'ينقص الطلب ' + short) : t('Wait for stock', 'انتظار المخزون'),
  }[k];
}
export function receiptNote(s: Simulation, t: Translate) {
  if (s.input.stock < s.input.qty)
    return t(
      'The receipt step is skipped when stock is short.',
      'يتجاوز المسار الإيصال عند نقص المخزون.',
    );
  if (!s.input.notify)
    return t('Receipt preview is turned off for this order.', 'معاينة الإيصال معطّلة لهذا الطلب.');
  if (s.status === 'failed')
    return t('Retry shipping to generate a receipt.', 'أعد محاولة الشحن لتجهيز الإيصال.');
  if (s.message)
    return t('Receipt preview created. No email was sent.', 'جهزت معاينة الإيصال. لم يُرسل بريد.');
  return t(
    'The receipt appears after the shipment is created and the receipt step runs.',
    'تظهر المعاينة بعد إنشاء الشحنة وتنفيذ خطوة الإيصال.',
  );
}
export function describe(k: StepId, s: Simulation, t: Translate) {
  const i = s.input,
    z = stepOf(s, k),
    n = i.qty - i.stock;
  if (z.status === 'skipped') {
    if (n > 0) return t('Skipped because stock is too low.', 'تم تجاوز الخطوة لنقص المخزون.');
    if (k === 'hold')
      return t(
        'Stock is available. This order bypasses the queue.',
        'المخزون كافٍ. لا يدخل الطلب قائمة الانتظار.',
      );
    return receiptNote(s, t);
  }
  switch (k) {
    case 'order':
      return i.city + ' · ' + amount(i.qty * i.price);
    case 'check':
      return n > 0
        ? t(
            'Short by ' + units(n) + '. Wait for stock.',
            'الكمية الناقصة ' + n + '. ينتظر الطلب التوريد.',
          )
        : t('Enough stock to reserve ' + units(i.qty) + '.', 'المخزون يكفي لحجز الكمية المطلوبة.');
    case 'reserve':
      return n > 0
        ? t('No stock will be reserved.', 'لن تُحجز أي كمية.')
        : s.reserved
          ? t(
              'Reserved ' + units(s.reserved) + '. ' + s.remaining + ' left in stock.',
              'تم حجز ' + s.reserved + '، والمتبقي ' + s.remaining + '.',
            )
          : t(
              'Reserve the requested quantity once, even if shipping needs a retry.',
              'تُحجز الكمية مرة واحدة ويبقى الحجز عند إعادة محاولة الشحن.',
            );
    case 'ship':
      return z.status === 'failed'
        ? t(
            'Carrier unavailable. Retry without reserving stock again.',
            'الناقل غير متاح. أعد المحاولة مع الاحتفاظ بالحجز.',
          )
        : s.shipment
          ? s.shipment + ' · ' + i.city
          : n > 0
            ? t('Shipping requires enough stock.', 'يتطلب الشحن توفر الكمية المطلوبة.')
            : t('Create a simulated shipment for ', 'إنشاء شحنة تجريبية إلى ') + i.city + '.';
    case 'email':
      return receiptNote(s, t);
    case 'hold':
      return n > 0
        ? t(
            'Wait for ' + units(n) + ' before shipping.',
            'الكمية الناقصة ' + n + '. يبقى الطلب قيد الانتظار.',
          )
        : t(
            'Use this route only when stock is insufficient.',
            'يسلك الطلب هذا الفرع عند نقص المخزون فقط.',
          );
  }
}
export function message(s: Simulation, t: Translate) {
  const n = s.input.qty - s.input.stock;
  if (s.status === 'failed')
    return t(
      'No shipment created. Retry with the same reservation.',
      'لم تُنشأ شحنة. أعد المحاولة مع الاحتفاظ بالحجز.',
    );
  if (s.status === 'backorder')
    return t(
      'Short by ' + units(n) + '. No stock reserved.',
      'الكمية الناقصة ' + n + '. لم تُحجز أي كمية.',
    );
  if (s.status === 'done')
    return s.message
      ? s.attempt > 1
        ? t('Retry succeeded. One reservation, one shipment.', 'نجحت الإعادة. حجز واحد وشحنة واحدة.')
        : t(
            'One shipment created. Receipt ready to preview.',
            'أُنشئت شحنة واحدة. الإيصال جاهز للمعاينة.',
          )
      : t('One shipment created. Receipt preview is off.', 'أُنشئت شحنة واحدة. معاينة الإيصال معطّلة.');
  if (s.status === 'ready' && s.input.failure && n <= 0)
    return t(
      'The first attempt will fail. Retry shipping without reserving stock again.',
      'ستفشل محاولة الشحن الأولى. أعد المحاولة مع الاحتفاظ بالحجز.',
    );
  if (s.shipment) return t('Shipment created. Receipt pending.', 'أُنشئت الشحنة. الإيصال قيد الانتظار.');
  if (s.reserved) return t('Stock reserved. Waiting for the carrier.', 'حُجزت الكمية بانتظار الناقل.');
  if (n > 0)
    return t('Stock is short. This order will go on hold.', 'المخزون ناقص. سينتقل الطلب إلى الانتظار.');
  return s.status === 'running'
    ? t('Draft label. Waiting for stock reservation.', 'مسودة ملصق بانتظار حجز الكمية.')
    : t(
        'Run this order or choose Carrier outage to test a retry.',
        'شغّل الطلب أو اختر تعطّل الناقل لتجربة إعادة المحاولة.',
      );
}
