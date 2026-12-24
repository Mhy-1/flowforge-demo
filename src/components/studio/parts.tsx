import type { ComponentProps, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { Simulation } from '@/lib/fulfillment/engine';
import { stateLabels, type Translate } from './text';

export function IconButton({
  title,
  icon: Icon,
  className = '',
  ...rest
}: ComponentProps<'button'> & { title: string; icon: LucideIcon }) {
  return (
    <button type="button" title={title} aria-label={title} className={('iconButton ' + className).trim()} {...rest}>
      <Icon size={18} />
    </button>
  );
}
export function Mono({ children }: { children: ReactNode }) {
  return (
    <bdi dir="ltr" className="mono">
      {children}
    </bdi>
  );
}
export function Status({ value, t, children }: { value: keyof ReturnType<typeof stateLabels>; t: Translate; children?: ReactNode }) {
  return (
    <span className={'status ' + value}>
      <i />
      {children || stateLabels(t)[value]}
    </span>
  );
}
/** The four numbers that settle whether a retry was safe. */
export function Stats({ sim, t }: { sim: Simulation; t: Translate }) {
  const pairs: [string, number][] = [
    [t('Reserved', 'المحجوز'), sim.reserved],
    [t('Left in stock', 'المتبقي'), sim.remaining],
    [t('Shipments', 'الشحنات'), Number(!!sim.shipment)],
    [t('Carrier calls', 'محاولات الشحن'), sim.events.filter((event) => event.id === 'ship').length],
  ];
  return (
    <dl className="stats">
      {pairs.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd key={value}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Details({ rows }: { rows: [string, string | number][] }) {
  return (
    <dl className="details">
      {rows.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>
            <bdi>{value}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
}
