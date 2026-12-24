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
export const units = (n: number) => n + (n === 1 ? ' unit' : ' units');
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
/** The page's headline. It says what has just happened to this order, in the order's own numbers. */
export function headline(s: Simulation, t: Translate): { title: string; note: string } {
  const { qty, stock, failure } = s.input;
  const missing = qty - stock;
  const counted = (n: number) => t(units(n), String(n));
  if (s.status === 'failed')
    return {
      title: t(`The carrier failed. ${units(s.reserved)} stay reserved.`, `تعطّل الناقل. الكمية ${s.reserved} ما زالت محجوزة.`),
      note: t('A retry repeats the shipping step only. Stock is not touched again.', 'تكرر المحاولة خطوة الشحن وحدها، ولا يتغير المخزون مرة ثانية.'),
    };
  if (s.status === 'backorder')
    return {
      title: t('On hold. Nothing was reserved.', 'الطلب بانتظار التوريد. لم يُحجز شيء.'),
      note: t(`The shelf is short by ${counted(missing)}.`, `ينقص المخزون ${counted(missing)}.`),
    };
  if (s.status === 'done')
    return s.attempt > 1
      ? {
          title: t('Shipped on the second try. Reserved once.', 'شُحن في المحاولة الثانية. حُجز مرة واحدة.'),
          note: t(`${s.remaining} left on the shelf, exactly as after the first try.`, `بقي في المخزون ${s.remaining}، كما كان بعد المحاولة الأولى.`),
        }
      : {
          title: t('Reserved once. Shipped once.', 'حُجز مرة. شُحن مرة.'),
          note: t(`${s.shipment} is on its way to ${s.input.city}. ${s.remaining} left on the shelf.`, `الشحنة ${s.shipment} إلى ${s.input.city}. بقي في المخزون ${s.remaining}.`),
        };
  const last = s.events.at(-1)?.id;
  if (last === 'ship') return { title: t('One label. One shipment.', 'ملصق واحد. شحنة واحدة.'), note: t('The receipt is next.', 'الإيصال هو الخطوة التالية.') };
  if (last === 'reserve')
    return { title: t(`${s.reserved} reserved. ${s.remaining} left.`, `حُجز ${s.reserved}. بقي ${s.remaining}.`), note: t('The stock is set aside before the carrier is asked.', 'يُحجز المخزون قبل طلب الناقل.') };
  if (last === 'check')
    return missing > 0
      ? { title: t(`${stock} on the shelf. ${qty} needed.`, `في المخزون ${stock}. المطلوب ${qty}.`), note: t('This order takes the other way out.', 'يسلك الطلب الفرع الآخر.') }
      : { title: t(`${stock} on the shelf. ${qty} needed.`, `في المخزون ${stock}. المطلوب ${qty}.`), note: t('Enough to go on.', 'الكمية تكفي للمتابعة.') };
  if (last === 'order') return { title: t('Order accepted.', 'استُلم الطلب.'), note: t('Next, the shelf.', 'التالي فحص المخزون.') };
  if (missing > 0)
    return {
      title: t(`${counted(missing)} short. This one has to wait.`, `ينقص الطلب ${counted(missing)}. عليه أن ينتظر.`),
      note: t('Run it and check that nothing gets reserved.', 'شغّله وتأكد أن شيئًا لا يُحجز.'),
    };
  if (failure)
    return {
      title: t('The carrier will fail once. Watch the stock.', 'سيتعطل الناقل مرة. راقب المخزون.'),
      note: t('It breaks after the stock is reserved. Then retry.', 'يحدث العطل بعد حجز المخزون. بعدها أعد المحاولة.'),
    };
  return {
    title: t('Reserve once. Ship once. Even when it breaks.', 'احجز مرة. اشحن مرة. حتى لو تعطّل.'),
    note: t('Run a fictional order, then take the carrier offline and see what happens to the stock.', 'شغّل طلبًا تجريبيًا، ثم عطّل الناقل وشاهد ما يحدث للمخزون.'),
  };
}
