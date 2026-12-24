import { useRef, useState, useLayoutEffect, type PointerEvent } from 'react';
import {
  Check,
  ChevronRight,
  CircleCheck,
  CircleX,
  GitBranch,
  Hand,
  LayoutGrid,
  Maximize,
  Minus,
  MousePointer2,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { nextStep, routeFor, stepOf, type StepId, type Simulation } from '@/lib/fulfillment/engine';
import { brief, sequence, stateLabels, statusOf, stepName, type Translate } from './text';
import { IconButton, Mark } from './parts';

type Point = [number, number];
type Positions = Partial<Record<StepId, Point>>;
type Drag = { pointer: number; origin: Point; initial: Point; node?: StepId; moved: boolean };
type Props = {
  sim: Simulation;
  t: Translate;
  rtl: boolean;
  playing: boolean;
  focus: StepId;
  select: (key: StepId) => void;
};
const wires: [StepId, StepId][] = [
  ['order', 'check'],
  ['check', 'reserve'],
  ['check', 'hold'],
  ['reserve', 'ship'],
  ['ship', 'email'],
];
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(value, min));
const cardWidth = 164,
  cardHeight = 78;
function layout(w: number, h: number) {
  const compact = w < 935;
  const margin = compact ? 40 : 64;
  const size = Math.min(
    1.22,
    (w - margin) / (compact ? 756 : 958),
    Math.max(0.95, (h - 28) / (compact ? 420 : 380)),
  );
  const width = (w - margin) / size;
  const gap = (width - cardWidth - 15) / (compact ? 3 : 4);
  const xy: Record<StepId, Point> = {
    order: [0, 144],
    check: [gap, 144],
    reserve: [gap * 2 + 15, 70],
    hold: [gap * 2 + 15, 227],
    ship: [gap * 3 + 15, 70],
    email: compact ? [gap * 3 + 15, 227] : [gap * 4 + 15, 70],
  };
  return { width, height: 366, size, xy, compact };
}

export default function Graph({ sim, t, rtl, focus, playing, select }: Props) {
  const graph = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [size, setSize] = useState({ w: 1000, h: 450 });
  const [positions, setPositions] = useState<Positions>({});
  const [pan, setPan] = useState<Point>([0, 0]);
  const [zoom, setZoom] = useState(100);
  const [hand, setHand] = useState(false);
  useLayoutEffect(() => {
    const el = graph.current!;
    let width = 0,
      height = 0;
    function measure() {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h || (width === w && height === h)) return;
      width = w;
      height = h;
      setSize({ w, h });
      setPan([0, 0]);
      setZoom(100);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const grid = layout(size.w, size.h);
  const scale = (grid.size * zoom) / 100;
  const route = routeFor(sim);
  const active = (key: StepId) =>
    playing && nextStep(sim) === key ? 'running' : stepOf(sim, key).status;
  function point(key: StepId): Point {
    const [x, y] = grid.xy[key],
      [dx, dy] = positions[key] ?? [0, 0];
    return [clamp(x + dx, 0, grid.width - cardWidth), clamp(y + dy, 50, 234)];
  }
  function pointerDown(e: PointerEvent<HTMLDivElement>) {
    const el = e.target as Element;
    if (e.button !== 0 || !e.isPrimary || el.closest('.toolbox,.canvasFoot,.sceneBar')) return;
    const node = hand
      ? undefined
      : (el.closest<HTMLElement>('[data-tile]')?.dataset.tile as StepId | undefined);
    drag.current = {
      pointer: e.pointerId,
      origin: [e.clientX, e.clientY],
      initial: node ? (positions[node] ?? [0, 0]) : pan,
      node,
      moved: false,
    };
  }
  function pointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointer) return;
    if (!e.buttons) {
      drag.current = null;
      return;
    }
    const dx = e.clientX - d.origin[0],
      dy = e.clientY - d.origin[1];
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId);
    d.moved = true;
    if (!d.node) {
      setPan([
        clamp(d.initial[0] + dx, -size.w * 0.7, size.w * 0.7),
        clamp(d.initial[1] + dy, -size.h * 0.6, size.h * 0.6),
      ]);
      return;
    }
    const [x, y] = grid.xy[d.node];
    setPositions({
      ...positions,
      [d.node]: [
        clamp(d.initial[0] + (dx / scale) * (rtl ? -1 : 1), -x, grid.width - x - cardWidth),
        clamp(d.initial[1] + dy / scale, 50 - y, 234 - y),
      ],
    });
  }
  function fit() {
    setPan([0, 0]);
    setZoom(100);
  }
  function edge([a, b]: [StepId, StepId]) {
    const flip = (x: number) => (rtl ? grid.width - x : x);
    const vertical = grid.compact && b === 'email',
      branch = a === 'check';
    let [x, y] = point(a),
      [end, ey] = point(b);
    x += vertical ? cardWidth / 2 : cardWidth;
    y += vertical ? cardHeight : cardHeight / 2 + (branch ? (b === 'hold' ? 13 : -13) : 0);
    end += vertical ? cardWidth / 2 : 0;
    ey += vertical ? 0 : cardHeight / 2;
    const dx = vertical ? 0 : Math.max((end - x) * 0.54, 18),
      dy = vertical ? (ey - y) * 0.5 : 0;
    const path =
      'M' +
      flip(x) +
      ' ' +
      y +
      ' C' +
      flip(x + dx) +
      ' ' +
      (y + dy) +
      ' ' +
      flip(end - dx) +
      ' ' +
      (ey - dy) +
      ' ' +
      flip(end) +
      ' ' +
      ey;
    const st = active(b);
    return (
      <g
        key={b}
        className={
          (route.includes(b) ? 'hot' : 'cold') +
          ' ' +
          (st === 'done' ? 'fired' : st === 'failed' ? 'broken' : '')
        }
      >
        <path d={path} />
        {(st === 'done' || st === 'failed') && <path className="trace" d={path} pathLength={1} />}
        {st === 'running' && <path className="signal" d={path} pathLength={1} />}
        {branch && (
          <g transform={'translate(' + flip((x + end) / 2) + ',' + (y + ey) / 2 + ')'}>
            <rect x="-16" y="-11" width="32" height="22" rx="5" />
            <text y="4" textAnchor="middle">
              {b === 'hold' ? t('No', 'لا') : t('Yes', 'نعم')}
            </text>
          </g>
        )}
      </g>
    );
  }
  function node(k: StepId, mobile: boolean) {
    const [x, y] = point(k),
      v = active(k),
      selected = focus === k;
    const incoming = k === 'email' && grid.compact ? 'top' : 'left',
      out = k === 'ship' && grid.compact ? 'bottom' : 'right';
    const Sign = {
      running: RefreshCw,
      done: mobile ? CircleCheck : Check,
      failed: mobile ? CircleX : X,
      skipped: Minus,
      idle: ChevronRight,
    }[v];
    const title = stepName(k, t),
      summary = brief(k, sim, t);
    const style =
      (mobile ? 'mobileNode ' : 'tile ') +
      k +
      ' ' +
      v +
      ' ' +
      (selected ? (mobile ? 'selected ' : 'sel ') : '') +
      (v === 'running' ? 'anim ' : '') +
      (route.includes(k) ? '' : 'off');
    return (
      <button
        key={k}
        className={style}
        data-act={'node:' + k}
        data-tile={mobile ? undefined : k}
        style={mobile ? undefined : { left: rtl ? grid.width - x - cardWidth : x, top: y }}
        aria-pressed={selected}
        aria-label={
          title +
          ' · ' +
          summary +
          ' · ' +
          (route.includes(k) ? stateLabels(t)[v] : t('Bypassed', 'خارج المسار'))
        }
        onKeyDown={(e) => {
          if (mobile || !e.shiftKey) return;
          const moves: Record<string, Point> = {
            ArrowUp: [0, -12],
            ArrowDown: [0, 12],
            ArrowLeft: [-12, 0],
            ArrowRight: [12, 0],
          };
          const move = moves[e.key];
          if (!move) return;
          e.preventDefault();
          const [x, y] = grid.xy[k],
            [left, top] = point(k);
          setPositions({
            ...positions,
            [k]: [
              clamp(left + move[0] * (rtl ? -1 : 1), 0, grid.width - cardWidth) - x,
              clamp(top + move[1], 50, 234) - y,
            ],
          });
        }}
        title={
          mobile
            ? undefined
            : t('Inspect step · Shift + arrows to move', 'افحص الخطوة · Shift مع الأسهم للتحريك')
        }
        onClick={(e) => {
          if (!mobile && e.detail && (hand || drag.current?.moved)) return;
          select(k);
          if (mobile) document.getElementById('inspector')?.scrollIntoView({ block: 'nearest' });
        }}
      >
        <Mark id={k} />
        {mobile ? (
          <>
            <b>{title}</b>
            <span className="sp" />
            <small>
              <bdi dir={k === 'check' ? 'ltr' : 'auto'}>{summary}</bdi>
            </small>
            <Sign size={16} className="flip" />
          </>
        ) : (
          <>
            <div>
              <b>{title}</b>
              <small>
                <bdi dir={k === 'check' ? 'ltr' : 'auto'}>{summary}</bdi>
              </small>
            </div>
            {v !== 'idle' && (
              <span className="nodeState" key={v}>
                <Sign size={13} />
              </span>
            )}
            {k !== 'order' && <i className={'port ' + incoming} />}
            {k !== 'hold' && k !== 'email' && <i className={'port ' + out} />}
            {k === 'check' && <i className="port right lower" />}
          </>
        )}
      </button>
    );
  }
  return (
    <>
      <div
        ref={graph}
        className={'scene ' + (hand ? 'hand' : 'select')}
        id="graph"
        data-state={statusOf(sim, playing)}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onLostPointerCapture={(e) => {
          if (e.target === e.currentTarget) drag.current = null;
        }}
        onPointerCancel={() => (drag.current = null)}
        onPointerUp={() => {
          drag.current = null;
        }}
      >
        <div className="sceneBar">
          <span>
            <GitBranch size={15} />
            {t('Route', 'المسار')}
          </span>
          <span className="bright">
            {sim.input.stock < sim.input.qty
              ? t('Wait for stock', 'انتظار التوريد')
              : sim.reserved
                ? t('Stock reserved', 'المخزون محجوز')
                : t('Stock available', 'المخزون متوفر')}
          </span>
        </div>
        <div className="toolbox">
          <IconButton
            icon={MousePointer2}
            title={t('Select and move', 'تحديد وتحريك')}
            aria-pressed={!hand}
            className={!hand ? 'on' : ''}
            onClick={() => setHand(false)}
          />
          <IconButton
            icon={Hand}
            title={t('Pan canvas', 'تحريك اللوحة')}
            aria-pressed={hand}
            className={hand ? 'on' : ''}
            onClick={() => setHand(true)}
          />
          <i />
          <IconButton
            data-act="arrange"
            icon={LayoutGrid}
            title={t('Restore layout', 'استعادة الترتيب')}
            onClick={() => {
              fit();
              setPositions({});
              setHand(false);
            }}
          />
        </div>
        <div
          className="plane"
          dir="ltr"
          style={{
            width: grid.width,
            height: grid.height,
            transform:
              'translate(-50%, -50%) translate(' + pan[0] + 'px,' + pan[1] + 'px) scale(' + scale + ')',
          }}
        >
          <svg aria-hidden="true" className="edges" viewBox={'0 0 ' + grid.width + ' ' + grid.height}>
            {wires.map(edge)}
          </svg>
          {sequence.map((k) => node(k, false))}
        </div>
        <div className="canvasFoot">
          <span className="legend">
            {!!sim.events.length && (
              <>
                <i className="reached" />
                {t('Executed', 'مُنفّذ')}
              </>
            )}
            {nextStep(sim) && (
              <>
                <i />
                {t('Planned path', 'المسار المتوقع')}
              </>
            )}
            <i className="bypass" />
            {t('Bypassed', 'متجاوز')}
          </span>
          <div className="zoombar">
            <IconButton
              icon={Minus}
              data-act="zoom:out"
              title={t('Zoom out', 'تصغير')}
              disabled={zoom <= 70}
              onClick={() => setZoom(zoom - 15)}
            />
            <button className="zval" data-act="fit" onClick={fit} title={t('Fit view', 'احتواء')}>
              <span id="zoomval">{zoom}%</span>
            </button>
            <IconButton
              icon={Plus}
              data-act="zoom:in"
              title={t('Zoom in', 'تكبير')}
              disabled={zoom >= 190}
              onClick={() => setZoom(zoom + 15)}
            />
            <IconButton icon={Maximize} title={t('Fit view', 'احتواء')} onClick={fit} />
          </div>
        </div>
      </div>
      <div className="mobGraph">{sequence.map((k) => node(k, true))}</div>
    </>
  );
}
