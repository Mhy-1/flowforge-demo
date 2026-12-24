import { Boxes, Clock3, GitBranch, Mail, ShoppingBag, Truck, type LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import type { Simulation, StepId } from '@/lib/fulfillment/engine';
import { stateLabels, type Translate } from './text';

export function IconButton({
  title,
  icon: Icon,
  className = '',
  ...rest
}: ComponentProps<'button'> & { title: string; icon: LucideIcon }) {
  return (
    <button type="button" title={title} aria-label={title} className={'ib ' + className} {...rest}>
      <Icon size={17} />
    </button>
  );
}
export function Mark({ id, size = 18 }: { id: StepId; size?: number }) {
  const Icon = {
    order: ShoppingBag,
    check: GitBranch,
    reserve: Boxes,
    ship: Truck,
    email: Mail,
    hold: Clock3,
  }[id];
  const tone = {
    order: 'lav',
    check: 'amber',
    reserve: 'blue',
    ship: 'aqua',
    email: 'pink',
    hold: 'slate',
  }[id];
  return (
    <span className={'nodeIcon ' + tone}>
      <Icon size={size} />
    </span>
  );
}
export function Mono({ children }: { children: ReactNode }) {
  return (
    <bdi dir="ltr" className="mono">
      {children}
    </bdi>
  );
}
export function Status({
  value,
  t,
  children,
}: {
  value: keyof ReturnType<typeof stateLabels>;
  t: Translate;
  children?: ReactNode;
}) {
  return (
    <span className={'status ' + value}>
      <i />
      {children || stateLabels(t)[value]}
    </span>
  );
}
export function Stats({ sim, t }: { sim: Simulation; t: Translate }) {
  const pairs = [
    [t('Reserved', 'المحجوز'), sim.reserved],
    [t('Remaining', 'المتبقي'), sim.remaining],
    [t('Shipments', 'الشحنات'), Number(!!sim.shipment)],
    [t('Ship attempts', 'محاولات الشحن'), sim.events.filter((e) => e.id === 'ship').length],
  ];
  return (
    <div className="stats">
      {pairs.map(([label, n]) => (
        <div key={label}>
          <small>{label}</small>
          <b>{n}</b>
        </div>
      ))}
    </div>
  );
}
export function Details({ rows }: { rows: [string, string | number][] }) {
  return (
    <div className="kv">
      {rows.map(([key, value]) => (
        <div key={key}>
          <span>{key}</span>
          <strong>
            <bdi>{value}</bdi>
          </strong>
        </div>
      ))}
    </div>
  );
}
