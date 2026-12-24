import { Pause, Play, RotateCcw, RotateCw, StepForward } from 'lucide-react';
import { complete, preset, scenario, type Scenario } from '@/lib/fulfillment/session';
import type { StepId, OrderInput } from '@/lib/fulfillment/engine';
import { keepInvalidField, NumberField, type FieldProps } from './Fields';
import { IconButton } from './parts';

type Props = Omit<FieldProps, 'change'> & {
  change: (input: OrderInput, focus?: StepId) => void;
  step: () => void;
  reset: () => void;
  run: () => void;
};

/** Every control in one place, in reach while the page scrolls. */
export function Dock({ entry, t, playing, change, restore, step, reset, run }: Props) {
  const { sim } = entry;
  const current = scenario(sim.input);
  const choices: [Scenario, string][] = [
    ['ok', t('In stock', 'مخزون كافٍ')],
    ['hold', t('Low stock', 'مخزون ناقص')],
    ['fail', t('Carrier outage', 'تعطّل الناقل')],
  ];
  const label = playing
    ? t('Pause', 'إيقاف مؤقت')
    : sim.status === 'failed'
      ? t('Retry shipping', 'إعادة المحاولة')
      : sim.status === 'running'
        ? t('Resume', 'متابعة')
        : sim.status === 'ready'
          ? t('Run order', 'تشغيل الطلب')
          : t('Run again', 'تشغيل مجددًا');
  const Icon = playing ? Pause : sim.status === 'failed' ? RotateCw : Play;
  return (
    <div className="dock" role="region" aria-label={t('Simulation controls', 'أدوات المحاكاة')}>
      <div className="setup">
      <fieldset className="scenarios" disabled={playing}>
        <legend className="unseen">{t('Test scenario', 'حالة التجربة')}</legend>
        {choices.map(([key, name]) => (
          <label key={key}>
            <input
              type="radio"
              name="scenario"
              value={key}
              checked={current === key}
              onChange={() => change(preset(sim.input, key), key === 'fail' ? 'ship' : 'check')}
            />
            <span>{name}</span>
          </label>
        ))}
      </fieldset>
      <div className="amounts">
        <NumberField field="qty" {...{ entry, t, playing, change, restore }} />
        <NumberField field="stock" {...{ entry, t, playing, change, restore }} />
      </div>
      </div>
      <div className="moves">
        <IconButton icon={RotateCcw} data-act="reset" title={t('Reset sample', 'استعادة الطلب')} onClick={reset} />
        <IconButton
          icon={StepForward}
          className="flip"
          data-act="step"
          title={t('Next step', 'الخطوة التالية')}
          disabled={playing || complete(sim)}
          onPointerDown={keepInvalidField}
          onClick={step}
        />
        <button type="button" className="run" data-act="run" onPointerDown={keepInvalidField} onClick={run}>
          <Icon size={17} strokeWidth={2.4} className={Icon === Play ? 'solid flip' : ''} />
          {label}
        </button>
      </div>
    </div>
  );
}
