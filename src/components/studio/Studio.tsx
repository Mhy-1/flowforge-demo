'use client';

import { useCallback, useEffect, useReducer, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronsUpDown,
  CloudOff,
  History as HistoryIcon,
  Languages,
  LayoutDashboard,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  StepForward,
  Workflow,
} from 'lucide-react';
import {
  complete,
  initialWorkspace,
  preset,
  scenario,
  studioReducer,
  type Scenario,
} from '@/lib/fulfillment/session';
import { type OrderInput, type StepId } from '@/lib/fulfillment/engine';
import { translate, type Language } from './text';
import { Brand } from '@/components/Brand';
import { IconButton, Mono } from './parts';
import { Orders, History } from './Orders';
import Graph from './Graph';
import { Output, type OutputMode } from './Output';
import { Inspector, InspectorDialog, type Drawer, type Pane } from './Inspector';

type Page = 'edit' | 'dash' | 'history';
type Start = { page: Page; lang: Language };
export default function Studio({ initial = { page: 'edit', lang: 'en' } }: { initial?: Start }) {
  const [{ workspace, playing }, dispatch] = useReducer(studioReducer, undefined, () => ({
    workspace: initialWorkspace(),
    playing: false,
  }));
  const setPlaying = useCallback(
    (enabled: boolean) => dispatch({ type: enabled ? 'play' : 'pause' }),
    [],
  );
  const [page, setPage] = useState<Page>(initial.page);
  const [lang, setLang] = useState<Language>(initial.lang);
  const [pane, setPane] = useState<Pane>('data');
  const [mode, setMode] = useState<OutputMode>('parcel');
  const [drawer, setDrawer] = useState<Drawer | null>(null);
  const [generation, resetLayout] = useReducer((n: number) => n + 1, 0);
  const entry = workspace.orders[workspace.current];
  const { sim, focus } = entry;
  const t = translate(lang),
    rtl = lang === 'ar';
  const pages = [
    ['dash', LayoutDashboard, t('Orders', 'الطلبات')],
    ['edit', Workflow, t('Editor', 'المحرّر')],
    ['history', HistoryIcon, t('Run history', 'سجل التشغيل')],
  ] as const;

  const runLabel = playing
    ? t('Pause', 'إيقاف مؤقت')
    : sim.status === 'failed'
      ? t('Retry shipping', 'إعادة المحاولة')
      : sim.status === 'running'
        ? t('Resume', 'متابعة')
        : sim.status === 'ready'
          ? t('Run workflow', 'تشغيل المسار')
          : t('Run again', 'تشغيل مجددًا');
  const RunIcon = playing ? Pause : sim.status === 'failed' ? RotateCw : Play;
  const inspect = useCallback(
    (index: number) => {
      setPlaying(false);
      setDrawer({ type: 'event', index });
    },
    [setPlaying],
  );
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
  }, [lang, rtl]);
  useEffect(() => {
    if (!playing) return;
    const handle = window.setTimeout(
      () => {
        dispatch({ type: 'advance' });
      },
      sim.events.length === 0 ? 410 : 650,
    );
    return () => clearTimeout(handle);
  }, [playing, sim]);
  function navigate(view: Page, id?: string) {
    setPlaying(false);
    setDrawer(null);
    if (id) {
      dispatch({ type: 'open', id });
      setMode('parcel');
      setPane('data');
    }
    setPage(view);
    window.scrollTo(0, 0);
    const url = new URL(location.href);
    url.searchParams.set('view', view);
    window.history.replaceState(null, '', url);
  }
  function select(key: StepId) {
    setPlaying(false);
    dispatch({ type: 'select', step: key });
    if (pane !== 'io') setPane('data');
    if (key === 'ship' || key === 'email') setMode(key === 'ship' ? 'parcel' : 'receipt');
  }
  function configure(input: OrderInput, key?: StepId) {
    setPlaying(false);
    dispatch({ type: 'configure', input, focus: key });
    setPane('data');
    if (key) setMode('parcel');
  }
  const inspectProps = {
    entry,
    t,
    playing,
    change: configure,
    restore: (e: typeof entry) => dispatch({ type: 'restore', entry: e }),
  };
  // Keep focus and visible validation on an invalid field. A pointer click otherwise
  // blurs it before the click event and would run the previous valid quantity.
  function keepInvalidField(e: React.PointerEvent<HTMLButtonElement>) {
    if (document.activeElement instanceof HTMLInputElement && !document.activeElement.validity.valid) {
      e.preventDefault();
    }
  }
  function invalidInput() {
    const target = document.querySelector<HTMLInputElement>('.forge input:invalid');
    if (!target) return false;
    target.focus();
    return true;
  }
  function start() {
    if (invalidInput()) return;
    if (playing) {
      setPlaying(false);
      return;
    }
    if (complete(sim)) dispatch({ type: 'restart' });
    setPlaying(true);
    setPane('log');
    setMode('parcel');
  }
  return (
    <div className="forge" dir={rtl ? 'rtl' : 'ltr'} lang={lang}>
      <header>
        <button className="brand" dir="ltr" aria-label="FlowForge" onClick={() => navigate('dash')}>
          <Brand />
        </button>
        <div className="rule" />
        <nav aria-label={t('Workspace', 'مساحة العمل')}>
          {pages.map(([key, Icon, label]) => (
            <button
              data-act={key}
              key={key}
              className={'navbtn ' + (page === key ? 'active' : '')}
              aria-pressed={page === key}
              onClick={() => navigate(key)}
            >
              <Icon size={16} />
              {label}
            </button>
          ))}
        </nav>
        <div className="sp" />
        <a
          href="/library"
          target="_blank"
          rel="noopener"
          className="libraryLink"
          title={t('Free-form builder · Arabic · New tab', 'محرّر المسارات الحر في تبويب جديد')}
        >
          {t('Flow library', 'مكتبة المسارات')}
          <ArrowUpRight size={15} />
        </a>
        <span className="local">
          <CloudOff size={15} />
          {t('Local simulation', 'محاكاة محلية')}
        </span>
        <button
          className="lang"
          data-act="language"
          onClick={() => {
            const next = rtl ? 'en' : 'ar';
            setLang(next);
            const url = new URL(location.href);
            url.searchParams.set('lang', next);
            window.history.replaceState(null, '', url);
          }}
        >
          <Languages size={16} />
          {t('العربية', 'English')}
        </button>
      </header>
      {page === 'edit' ? (
        <>
          <div className="toolbar" role="region" aria-label={t('Simulation controls', 'أدوات المحاكاة')}>
            <div className="ident">
              <h1 className="smallbrand">
                <Workflow size={17} />
                {t('Order fulfillment', 'تجهيز الطلبات')}
              </h1>
              <i className="rule" />
              <button className="orderId" onClick={() => navigate('dash')}>
                <Mono>{sim.input.id}</Mono>
                <ChevronsUpDown size={15} />
              </button>
            </div>
            <span className="sp" />
            <div className="buttons">
              <label className="scenario">
                <span className="scenarioName">{t('Scenario', 'السيناريو')}</span>

                <select
                  data-field="scenario"
                  aria-label={t('Test scenario', 'حالة التجربة')}
                  value={scenario(sim.input)}
                  disabled={playing}
                  onChange={(e) => {
                    const key = e.target.value as Scenario;
                    configure(preset(sim.input, key), key === 'fail' ? 'ship' : 'check');
                  }}
                >
                  <option value="ok">{t('In stock', 'مخزون كافٍ')}</option>
                  <option value="hold">{t('Low stock', 'مخزون ناقص')}</option>
                  <option value="fail">{t('Carrier outage', 'تعطّل الناقل')}</option>
                </select>
                <ChevronDown className="i" size={14} />
              </label>
              <IconButton
                icon={SlidersHorizontal}
                data-act="settings"
                title={t('Simulation settings', 'إعدادات المحاكاة')}
                onClick={() => {
                  setPlaying(false);
                  setDrawer({ type: 'settings' });
                }}
              />
              <IconButton
                icon={RotateCcw}
                data-act="reset"
                title={t('Reset sample', 'استعادة الطلب')}
                onClick={() => {
                  setPlaying(false);
                  dispatch({ type: 'reset' });
                  setPane('data');
                  setMode('parcel');
                  resetLayout();
                }}
              />
              <IconButton
                icon={StepForward}
                data-act="step"
                onPointerDown={keepInvalidField}
                title={t('Next step', 'الخطوة التالية')}
                disabled={playing || complete(sim)}
                onClick={() => {
                  if (invalidInput()) return;
                  setPane('log');
                  dispatch({ type: 'advance' });
                }}
              />
              <button
                className="primary go"
                data-act="run"
                onPointerDown={keepInvalidField}
                onClick={start}
              >
                <RunIcon size={16} className={RunIcon === Play ? 'filled' : ''} />
                {runLabel}
              </button>
            </div>
          </div>
          <main className="studio">
            <section className="workspace" aria-label={t('Order workflow', 'مسار الطلب')}>
              <Graph
                key={generation}
                sim={sim}
                t={t}
                rtl={rtl}
                playing={playing}
                focus={focus}
                select={select}
              />
              <Inspector {...inspectProps} pane={pane} setPane={setPane} inspect={inspect} />
            </section>
            <Output sim={sim} t={t} mode={mode} setMode={setMode} />
          </main>
        </>
      ) : page === 'dash' ? (
        <Orders workspace={workspace} t={t} open={(id) => navigate('edit', id)} />
      ) : (
        <History
          workspace={workspace}
          t={t}
          inspect={(record) => setDrawer({ type: 'record', record })}
        />
      )}
      {drawer && (
        <InspectorDialog
          {...inspectProps}
          drawer={drawer}
          close={() => setDrawer(null)}
          open={(id) => navigate('edit', id)}
        />
      )}
    </div>
  );
}
