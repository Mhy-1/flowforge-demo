import { useState } from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import type { Simulation } from '@/lib/fulfillment/engine';
import { samples } from '@/lib/fulfillment/orders';
import { historyLimit, type Workspace, type RunRecord } from '@/lib/fulfillment/session';
import { amount, duration, headline, product, stateLabels, statusOf, type Translate } from './text';
import { Mono, Stats, Status } from './parts';
import { Parcel } from './Parcel';

type ListProps = { t: Translate; workspace: Workspace };
type FilterOption = [string, string, number];
function Filters({
  options,
  value,
  choose,
}: {
  options: FilterOption[];
  value: string;
  choose: (id: string) => void;
}) {
  return (
    <div className="filters">
      {options.map(([id, label, n]) => (
        <button
          key={id}
          data-act={'filter:' + id}
          onClick={() => choose(id)}
          aria-pressed={id === value}
          className={value === id ? 'active' : ''}
        >
          {label}
          <b>{n}</b>
        </button>
      ))}
    </div>
  );
}
export function Orders({ t, workspace, open }: { open: (id: string) => void } & ListProps) {
  const [filter, setFilter] = useState('all');
  const [pick, setPick] = useState(workspace.current);
  const all = samples.map((s) => workspace.orders[s.id].sim);
  const list = all.filter(
    (s) => filter === 'all' || (filter === 'todo' ? s.status !== 'done' : s.status === 'done'),
  );
  const selected = list.find((s) => s.input.id === pick) ?? list[0];
  const done = all.filter((s) => s.status === 'done').length;
  function choose(s: Simulation) {
    setPick(s.input.id);
    if (window.innerWidth < 960) document.getElementById('preview')?.scrollIntoView({ block: 'start' });
  }
  return (
    <main className="orders">
      <section className="queue">
        <h1>{t('Orders', 'الطلبات')}</h1>
        <Filters
          value={filter}
          choose={setFilter}
          options={[
            ['all', t('All orders', 'كل الطلبات'), all.length],
            ['todo', t('Open', 'المفتوحة'), all.length - done],
            ['done', t('Completed', 'المكتملة'), done],
          ]}
        />
        <div className="orderRow columns" aria-hidden="true">
          <span>{t('Customer', 'العميل')}</span>
          <span>{t('Order', 'الطلب')}</span>
          <span>{t('Status', 'الحالة')}</span>
          <span>{t('Subtotal', 'المجموع')}</span>
        </div>
        <div className="rows" key={filter}>
          {list.map((s) => {
            const input = s.input;
            return (
              <button
                type="button"
                key={input.id}
                data-act={'choose:' + input.id}
                onClick={() => choose(s)}
                className="orderRow"
                aria-pressed={s === selected}
              >
                <span className="person">
                  <b>
                    <bdi>{input.name}</bdi>
                  </b>
                  <small>
                    {input.qty} × {product(input, t)}
                  </small>
                </span>
                <Mono>{input.id}</Mono>
                <Status value={statusOf(s)} t={t} />
                <Mono>{amount(input.qty * input.price)}</Mono>
              </button>
            );
          })}
          {!list.length && <p className="quiet">{t('No matching orders.', 'لا توجد طلبات مطابقة.')}</p>}
        </div>
      </section>
      {selected && (
        <aside className="preview" id="preview" aria-label={t('Selected order', 'الطلب المختار')}>
          <Parcel sim={selected} t={t} />
          <h2>{headline(selected, t).title}</h2>
          <p>{headline(selected, t).note}</p>
          <Stats sim={selected} t={t} />
          <button type="button" className="solidButton" data-act={'open:' + selected.input.id} onClick={() => open(selected.input.id)}>
            {t('Open in studio', 'فتح في الاستوديو')}
            <ArrowRight size={17} className="flip" />
          </button>
        </aside>
      )}
    </main>
  );
}
export function History({
  t,
  workspace,
  inspect,
}: ListProps & { inspect: (record: RunRecord) => void }) {
  const [filter, setFilter] = useState('all');
  const { history } = workspace;
  const list = history.filter((r) => filter === 'all' || filter === r.sim.status);
  const options: FilterOption[] = [['all', t('All runs', 'كل التشغيلات'), history.length]];
  for (const k of ['done', 'failed', 'backorder'] as const)
    options.push([k, stateLabels(t)[k], history.filter((r) => r.sim.status === k).length]);
  return (
    <main className="runs">
      <h1>{t('Runs', 'التشغيلات')}</h1>
      <p className="note">
        {t(
          `The latest ${historyLimit} results. A retry finishes the run it belongs to instead of starting a new one.`,
          `آخر ${historyLimit} نتيجة. إعادة المحاولة تُكمل تشغيلها نفسه ولا تبدأ تشغيلًا جديدًا.`,
        )}
      </p>
      <Filters options={options} value={filter} choose={setFilter} />
      <div className="runRow columns" aria-hidden="true">
        {[t('Run', 'التشغيل'), t('Customer', 'العميل'), t('Order', 'الطلب'), t('Outcome', 'النتيجة'), t('Duration', 'المدة')].map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <div className="rows">
        {list.map((record) => (
          <button type="button" key={record.no} className="runRow" data-act={'record:' + record.no} onClick={() => inspect(record)}>
            <Mono>#{record.no}</Mono>
            <span className="person">
              <b>
                <bdi>{record.sim.input.name}</bdi>
              </b>
              <small>{record.seed ? t('Sample', 'مثال') : t('This session', 'هذه الجلسة')}</small>
            </span>
            <Mono>{record.sim.input.id}</Mono>
            <Status value={statusOf(record.sim)} t={t} />
            <Mono>{duration(record.sim.elapsed)}</Mono>
            <ChevronRight size={16} className="flip" />
          </button>
        ))}
      </div>
      {!list.length && <p className="quiet">{t('No runs match this filter.', 'لا توجد تشغيلات مطابقة.')}</p>}
    </main>
  );
}
