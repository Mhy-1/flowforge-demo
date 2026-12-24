'use client';

import { useCallback, useEffect, useReducer, useState } from 'react';
import { ArrowUpRight, ChevronDown, Languages } from 'lucide-react';
import { complete, initialWorkspace, studioReducer } from '@/lib/fulfillment/session';
import { nextStep, type OrderInput, type StepId } from '@/lib/fulfillment/engine';
import { Brand } from '@/components/Brand';
import { headline, product, translate, type Language } from './text';
import { Mono, Stats } from './parts';
import { Orders, History } from './Orders';
import { Flow } from './Flow';
import { Parcel } from './Parcel';
import { Dock } from './Dock';
import { RunCard, StepCard } from './Bench';
import { PaperCard } from './Papers';
import { StudioDialog, type Drawer } from './Dialogs';

type Page = 'edit' | 'dash' | 'history';
type Start = { page: Page; lang: Language };

/** How long a step stays on screen. The packing of the parcel needs the longest look. */
const pace: Record<StepId, number> = { order: 520, check: 760, reserve: 760, ship: 1720, email: 1150, hold: 760 };

export default function Studio({ initial = { page: 'edit', lang: 'en' } }: { initial?: Start }) {
  const [{ workspace, playing }, dispatch] = useReducer(studioReducer, undefined, () => ({
    workspace: initialWorkspace(),
    playing: false,
  }));
  const [page, setPage] = useState<Page>(initial.page);
  const [lang, setLang] = useState<Language>(initial.lang);
  const [drawer, setDrawer] = useState<Drawer | null>(null);
  const entry = workspace.orders[workspace.current];
  const { sim, focus } = entry;
  const t = translate(lang),
    rtl = lang === 'ar';
  const { title, note } = headline(sim, t);
  const pause = () => dispatch({ type: 'pause' });

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  }, [lang, rtl]);
  useEffect(() => {
    const step = nextStep(sim);
    if (!playing || !step) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const handle = window.setTimeout(() => dispatch({ type: 'advance' }), calm ? 260 : pace[step]);
    return () => clearTimeout(handle);
  }, [playing, sim]);

  function remember(key: string, value: string) {
    const url = new URL(location.href);
    url.searchParams.set(key, value);
    window.history.replaceState(null, '', url);
  }
  function navigate(view: Page, id?: string) {
    pause();
    setDrawer(null);
    if (id) dispatch({ type: 'open', id });
    setPage(view);
    window.scrollTo(0, 0);
    remember('view', view);
  }
  const change = (input: OrderInput, step?: StepId) => {
    pause();
    dispatch({ type: 'configure', input, focus: step });
  };
  const fields = {
    entry,
    t,
    playing,
    change,
    restore: (previous: typeof entry) => dispatch({ type: 'restore', entry: previous }),
  };
  function invalidInput() {
    const field = document.querySelector<HTMLInputElement>('.dock input:invalid');
    field?.focus();
    return !!field;
  }
  const run = useCallback(() => {
    if (invalidInput()) return;
    if (playing) return dispatch({ type: 'pause' });
    if (complete(sim)) dispatch({ type: 'restart' });
    dispatch({ type: 'play' });
  }, [playing, sim]);

  const pages: [Page, string][] = [
    ['edit', t('Studio', 'الاستوديو')],
    ['dash', t('Orders', 'الطلبات')],
    ['history', t('Runs', 'التشغيلات')],
  ];
  return (
    <div className="forge" dir={rtl ? 'rtl' : 'ltr'} lang={lang}>
      <header className="bar">
        <button type="button" className="brand" dir="ltr" aria-label="FlowForge" onClick={() => navigate('edit')}>
          <Brand />
        </button>
        <nav aria-label={t('Workspace', 'مساحة العمل')}>
          {pages.map(([key, label]) => (
            <button type="button" data-act={key} key={key} aria-pressed={page === key} onClick={() => navigate(key)}>
              {label}
            </button>
          ))}
          <a href="/library" title={t('Build your own workflow, in Arabic', 'ابنِ مسارك بنفسك')}>
            {t('Builder', 'المنشئ')}
            <ArrowUpRight size={14} className="outward" />
          </a>
        </nav>
        <a className="barItem" href="https://github.com/Mhy-1/flowforge-demo" target="_blank" rel="noopener noreferrer">
          {t('Source', 'الكود')}
          <ArrowUpRight size={14} className="outward" />
        </a>
        <button
          type="button"
          className="barItem"
          data-act="language"
          onClick={() => {
            const next = rtl ? 'en' : 'ar';
            setLang(next);
            remember('lang', next);
          }}
        >
          <Languages size={16} />
          <span lang={rtl ? 'en' : 'ar'}>{t('العربية', 'English')}</span>
        </button>
      </header>

      {page === 'edit' ? (
        <main className="studio">
          <h1 className="unseen">{t('FlowForge order studio', 'استوديو الطلبات في FlowForge')}</h1>
          <section className="stage" data-status={sim.status} aria-label={t('Current order', 'الطلب الحالي')}>
            <div className="lead">
              <button type="button" className="orderChip" onClick={() => navigate('dash')} title={t('Choose another order', 'اختر طلبًا آخر')}>
                <Mono>{sim.input.id}</Mono>
                <span>
                  <i>
                    <bdi>{sim.input.name}</bdi> ·{' '}
                  </i>
                  {sim.input.qty} × {product(sim.input, t)}
                </span>
                <ChevronDown size={15} />
              </button>
              <div role="status">
                <p className="headline" key={title}>
                  {title.split(/(?<=\.) /).map((sentence) => (
                    <span key={sentence}>{sentence}&nbsp;</span>
                  ))}
                </p>
                <p className="note">{note}</p>
              </div>
            </div>
            <Parcel sim={sim} t={t} />
            <Flow
              sim={sim}
              t={t}
              rtl={rtl}
              playing={playing}
              focus={focus}
              retry={run}
              select={(step) => {
                pause();
                dispatch({ type: 'select', step });
              }}
            />
          </section>
          <Dock
            {...fields}
            run={run}
            reset={() => {
              pause();
              dispatch({ type: 'reset' });
            }}
            step={() => {
              if (!invalidInput()) dispatch({ type: 'advance' });
            }}
          />
          <Stats sim={sim} t={t} />
          <div className="bench">
            <RunCard
              sim={sim}
              t={t}
              playing={playing}
              inspect={(index) => {
                pause();
                setDrawer({ type: 'event', index });
              }}
            />
            <PaperCard sim={sim} t={t} />
            <StepCard {...fields} />
          </div>
          <footer className="fineLine">
            <span>
              {t(
                'Fictional orders and simulated times. Nothing is sent, and a reload brings every sample back.',
                'طلبات تجريبية وأوقات محاكاة. لا يُرسل شيء، وتعود الأمثلة كلها عند تحديث الصفحة.',
              )}
            </span>
            <a href="https://mdajam.com" target="_blank" rel="noopener noreferrer">
              {t('Mshary Dajam', 'مشاري دعجم')}
            </a>
          </footer>
        </main>
      ) : page === 'dash' ? (
        <Orders workspace={workspace} t={t} open={(id) => navigate('edit', id)} />
      ) : (
        <History workspace={workspace} t={t} inspect={(record) => setDrawer({ type: 'record', record })} />
      )}
      {drawer && <StudioDialog drawer={drawer} entry={entry} t={t} close={() => setDrawer(null)} open={(id) => navigate('edit', id)} />}
    </div>
  );
}
