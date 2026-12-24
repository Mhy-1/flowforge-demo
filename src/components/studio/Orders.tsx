import { useState } from 'react';
import { Cable, ChevronRight, Headphones, Speaker } from 'lucide-react';
import type { Simulation } from '@/lib/fulfillment/engine';
import { sampleFor, samples } from '@/lib/fulfillment/orders';
import { historyLimit, type Workspace, type RunRecord } from '@/lib/fulfillment/session';
import { amount, duration, stateLabels, statusOf, type Translate } from './text';
import { Mono, Status } from './parts';
import { Output } from './Output';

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
        <div className="deskHead">
          <h1>{t('Order desk', 'إدارة الطلبات')}</h1>
          <p>{t('Pick a sample order to inspect its workflow.', 'اختر طلبًا تجريبيًا لفحص مساره.')}</p>
        </div>
        <Filters
          value={filter}
          choose={setFilter}
          options={[
            ['all', t('All orders', 'كل الطلبات'), all.length],
            ['todo', t('Open', 'المفتوحة'), all.length - done],
            ['done', t('Completed', 'المكتملة'), done],
          ]}
        />
        <div className="qRow columns">
          <span>{t('Customer', 'العميل')}</span>
          <span>{t('Order', 'الطلب')}</span>
          <span>{t('Status', 'الحالة')}</span>
          <span>{t('Subtotal', 'المجموع')} · USD</span>
        </div>
        <div className="queueList" key={filter}>
          {list.map((s) => {
            const i = s.input;
            const Icon = { speaker: Speaker, headphones: Headphones, hub: Cable }[
              sampleFor(i.id).product
            ];
            return (
              <button
                key={i.id}
                data-act={'choose:' + i.id}
                onClick={() => choose(s)}
                className={'qRow' + (s === selected ? ' selected' : '')}
                aria-pressed={s === selected}
              >
                <div className="person">
                  <span className="nodeIcon">
                    <Icon size={17} />
                  </span>
                  <div>
                    <strong>
                      <bdi>{i.name}</bdi>
                    </strong>
                    <small>
                      <bdi>{i.city}</bdi>
                    </small>
                    <small className="mobileId">
                      <Mono>{i.id}</Mono>
                    </small>
                  </div>
                </div>
                <Mono>{i.id}</Mono>
                <Status value={statusOf(s)} t={t} />
                <b>
                  <bdi dir="ltr">{amount(i.qty * i.price)}</bdi>
                </b>
              </button>
            );
          })}
          {!list.length && <p className="empty">{t('No matching orders.', 'لا توجد طلبات مطابقة.')}</p>}
        </div>
      </section>
      {selected && <Output sim={selected} t={t} open={() => open(selected.input.id)} />}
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
    <main className="historyPage">
      <div className="deskHead">
        <h1>{t('Run history', 'سجل التشغيل')}</h1>
        <p>
          {t(
            'Shows up to ' +
              historyLimit +
              ' results. A retry updates the original run when it finishes. All times are simulated.',
            'يعرض السجل آخر ' +
              historyLimit +
              ' نتيجة كحد أقصى، بما فيها الأمثلة. تُحدَّث النتيجة عند اكتمال إعادة المحاولة. الأوقات للمحاكاة.',
          )}
        </p>
      </div>
      <Filters options={options} value={filter} choose={setFilter} />
      <div className="recordRow columns">
        {[
          t('Run', 'التشغيل'),
          t('Customer', 'العميل'),
          t('Order', 'الطلب'),
          t('Outcome', 'النتيجة'),
          t('Duration', 'المدة'),
        ].map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      {list.map((r) => (
        <button key={r.no} className="recordRow" data-act={'record:' + r.no} onClick={() => inspect(r)}>
          <Mono>#{r.no}</Mono>
          <div className="hName">
            <strong>
              <bdi>{r.sim.input.name}</bdi>
            </strong>
            <small>{r.seed ? t('Sample', 'تجريبي') : t('This session', 'هذه الجلسة')}</small>
          </div>
          <Mono>{r.sim.input.id}</Mono>
          <Status value={statusOf(r.sim)} t={t} />
          <Mono>{duration(r.sim.elapsed)}</Mono>
          <ChevronRight size={16} className="flip" />
        </button>
      ))}
      {!list.length && (
        <p className="empty">{t('No runs match this filter.', 'لا توجد تشغيلات مطابقة.')}</p>
      )}
    </main>
  );
}
