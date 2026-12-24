import { useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { OrderInput } from '@/lib/fulfillment/engine';
import type { OrderState } from '@/lib/fulfillment/session';
import type { Translate } from './text';

export type FieldProps = {
  entry: OrderState;
  t: Translate;
  playing: boolean;
  change: (input: OrderInput) => void;
  restore: (entry: OrderState) => void;
};

/**
 * For every button that starts or steps an order. Pressing it would take focus from an invalid
 * field first, which clears the mistake from sight and runs the previous valid quantity.
 */
export function keepInvalidField(event: React.PointerEvent) {
  const field = document.activeElement;
  if (field instanceof HTMLInputElement && !field.validity.valid) event.preventDefault();
}

export function NumberField({ field, entry, playing, change, restore, t }: FieldProps & { field: 'qty' | 'stock' }) {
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
  function edit(element: HTMLInputElement) {
    setDraft(element.value);
    const valid = element.validity.valid;
    setError(!valid);
    const old = origin.current;
    if (!valid || element.valueAsNumber === old.sim.input[field]) restore(old);
    else change({ ...old.sim.input, [field]: element.valueAsNumber });
  }
  return (
    <div className="num">
      <span aria-hidden="true">{qty ? t('Qty', 'الكمية') : t('Stock', 'المخزون')}</span>
      <div dir="ltr">
        <button type="button" aria-label={'− ' + label} disabled={value <= min || playing} onClick={() => change({ ...input, [field]: value - 1 })}>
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
          onChange={(event) => edit(event.currentTarget)}
          onBlur={() => {
            setDraft(null);
            setError(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
        />
        <button type="button" aria-label={'+ ' + label} disabled={value >= max || playing} onClick={() => change({ ...input, [field]: value + 1 })}>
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

export function Toggle({ field, t, entry, playing, change }: FieldProps & { field: 'failure' | 'notify' }) {
  const input = entry.sim.input,
    failure = field === 'failure',
    short = input.stock < input.qty;
  return (
    <button
      type="button"
      data-act={'toggle:' + field}
      className="toggle"
      role="switch"
      aria-checked={input[field]}
      disabled={playing || (failure && short)}
      onClick={() => change({ ...input, [field]: !input[field] })}
    >
      <span>
        <b>{failure ? t('Carrier outage', 'تعطّل الناقل') : t('Receipt preview', 'معاينة الإيصال')}</b>
        <small>
          {!failure
            ? t('Prepare one after shipping', 'يُجهَّز بعد الشحن')
            : short
              ? t('Needs enough stock to ship', 'يتطلّب الشحن مخزونًا كافيًا')
              : t('Fail the first attempt only', 'تفشل محاولة الشحن الأولى فقط')}
        </small>
      </span>
      <i />
    </button>
  );
}
