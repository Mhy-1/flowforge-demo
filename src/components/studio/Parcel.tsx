import { useEffect, useMemo, useRef, useState } from 'react';
import Image, { type StaticImageData } from 'next/image';
import type { Simulation } from '@/lib/fulfillment/engine';
import { sku } from '@/lib/fulfillment/orders';
import type { ParcelScene, ParcelState } from './parcel/scene';
import empty from './parcel/empty.webp';
import packed from './parcel/packed.webp';
import failed from './parcel/failed.webp';
import shipped from './parcel/shipped.webp';
import type { Translate } from './text';

const stills: Record<string, StaticImageData> = { empty, packed, failed, shipped };

/** Whether 3D runs well here. Asked once, and taken back if the frames turn out slow. */
let smooth: boolean | undefined;
/** Without a graphics chip, WebGL is drawn by the processor and freezes the page for seconds. */
function hasGraphics() {
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  let name = String(gl.getParameter(gl.RENDERER));
  // Chrome and Safari hide the chip's name here and give it through an extension. Firefox just says it.
  const info = name === 'WebKit WebGL' && gl.getExtension('WEBGL_debug_renderer_info');
  if (info) name = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !/swiftshader|llvmpipe|softpipe|basic render|software/i.test(name);
}

/** The drawing follows the order record, so it can never show stock or a label the engine did not produce. */
function parcelState({ input, reserved, shipment, status }: Simulation): ParcelState {
  return {
    items: reserved,
    closed: reserved > 0,
    taped: !!shipment,
    label: shipment
      ? { shipment, order: input.id, name: input.name, city: input.city, sku: sku(input), qty: input.qty }
      : null,
    failed: status === 'failed',
  };
}

function inWords({ reserved, shipment, status }: Simulation, t: Translate) {
  const content = reserved
    ? t(`${reserved} inside`, `بداخله ${reserved}`)
    : t('open and empty', 'مفتوح وفارغ');
  const label = shipment
    ? t(`taped, label ${shipment}`, `مغلق بشريط، والملصق ${shipment}`)
    : status === 'failed'
      ? t('closed, no shipping label', 'مغلق بلا ملصق شحن')
      : t('no shipping label', 'بلا ملصق شحن');
  return t('Parcel: ', 'الطرد: ') + content + t(', ', '، ') + label;
}

export function Parcel({ sim, t }: { sim: Simulation; t: Translate }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ParcelScene | null>(null);
  // A still picture stands in until the 3D code arrives, and stays where 3D cannot run well.
  const [live, setLive] = useState(false);
  const state = useMemo(() => parcelState(sim), [sim]);
  const latest = useRef(state);
  const grip = useRef<{ x: number; y: number } | null>(null);
  const look = sim.shipment ? 'shipped' : sim.status === 'failed' ? 'failed' : sim.reserved ? 'packed' : 'empty';

  useEffect(() => {
    latest.current = state;
    scene.current?.set(state);
  }, [state]);

  useEffect(() => {
    if (!(smooth ??= hasGraphics())) return;
    const element = canvas.current!;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let gone = false;
    let observer: ResizeObserver | undefined;
    function stop() {
      observer?.disconnect();
      scene.current?.dispose();
      scene.current = null;
    }
    void Promise.all([import('./parcel/scene'), document.fonts.ready])
      .then(([{ ParcelScene }]) => {
        if (gone) return;
        const made = new ParcelScene(element, {
          calm,
          tooSlow: () => {
            smooth = false;
            stop();
            setLive(false);
          },
        });
        scene.current = made;
        observer = new ResizeObserver(() =>
          made.resize(element.clientWidth, element.clientHeight, devicePixelRatio),
        );
        observer.observe(element);
        made.set(latest.current);
        setLive(true);
      })
      .catch(() => {});
    return () => {
      gone = true;
      stop();
    };
  }, []);

  const release = () => {
    grip.current = null;
    scene.current?.turn(0, 0);
  };
  const words = inWords(sim, t);
  return (
    <div className="parcel" data-parcel={look} data-live={live || undefined}>
      <span className="still">
        <Image src={stills[look]} alt={live ? '' : words} fill sizes="(max-width: 960px) 100vw, 45vw" priority draggable={false} />
      </span>
      <canvas
        ref={canvas}
        role="img"
        tabIndex={live ? 0 : -1}
        aria-hidden={!live}
        aria-label={words}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          grip.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          if (grip.current)
            return scene.current?.turn((event.clientX - grip.current.x) / 130, (event.clientY - grip.current.y) / 260);
          if (event.pointerType !== 'mouse' || event.buttons) return;
          // It leans a little toward the pointer, which is how a visitor finds out that it turns.
          const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
          scene.current?.lean((event.clientX - left) / width - 0.5, (event.clientY - top) / height - 0.5);
        }}
        onPointerLeave={() => !grip.current && scene.current?.lean(0, 0)}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={(event) => {
          const turns: Record<string, [number, number]> = { ArrowLeft: [-0.7, 0], ArrowRight: [0.7, 0], ArrowUp: [0, 0.25], ArrowDown: [0, -0.2] };
          const turn = turns[event.key];
          if (!turn) return;
          event.preventDefault();
          scene.current?.turn(...turn);
        }}
        onKeyUp={release}
        onBlur={release}
      />
    </div>
  );
}
