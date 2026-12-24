export interface LabelText {
  shipment: string;
  order: string;
  name: string;
  city: string;
  sku: string;
  qty: number;
}

export const LIME = '#c9f73a';
const INK = '#111113';

/** The page's own typefaces. Next.js renames them, so their names are read from the page. */
function type() {
  const style = getComputedStyle(document.documentElement);
  return {
    sans: `${style.getPropertyValue('--geist') || 'Inter'}, system-ui, sans-serif`,
    mono: `${style.getPropertyValue('--geist-mono') || 'ui-monospace'}, monospace`,
  };
}

function sheet(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')!];
}

/** A steady stream of numbers from a seed, so that the same order always prints the same bars. */
function stream(seed: string) {
  let state = 2166136261;
  for (const letter of seed) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507);
    state = Math.imul(state ^ (state >>> 13), 3266489909);
    return ((state ^= state >>> 16) >>> 0) / 4294967296;
  };
}

export function drawTape(): HTMLCanvasElement {
  const [canvas, pen] = sheet(2048, 128);
  const { sans } = type();
  pen.fillStyle = LIME;
  pen.fillRect(0, 0, 2048, 128);
  pen.fillStyle = INK;
  pen.textBaseline = 'middle';
  pen.font = `700 62px ${sans}`;
  const word = 'FLOWFORGE';
  for (let x = 0; x < 2048; x += 512) {
    pen.fillText(word, x + 26, 68);
    pen.fillRect(x + 428, 60, 46, 9);
    pen.beginPath();
    pen.moveTo(x + 466, 44);
    pen.lineTo(x + 490, 64.5);
    pen.lineTo(x + 466, 85);
    pen.fill();
  }
  return canvas;
}

export function drawLabel({ shipment, order, name, city, sku, qty }: LabelText): HTMLCanvasElement {
  const [canvas, pen] = sheet(1300, 920);
  const { sans, mono } = type();
  pen.fillStyle = '#fbfbf8';
  pen.beginPath();
  pen.roundRect(0, 0, 1300, 920, 26);
  pen.fill();
  pen.fillStyle = INK;
  pen.textBaseline = 'alphabetic';
  const write = (text: string, x: number, y: number, font: string, align: CanvasTextAlign = 'left') => {
    pen.font = font;
    pen.textAlign = align;
    pen.fillText(text, x, y);
  };
  write(shipment, 60, 158, `600 124px ${mono}`);
  pen.fillRect(60, 212, 1180, 10);
  write(name, 60, 352, `600 108px ${sans}`);
  write(city, 60, 446, `400 80px ${sans}`);
  write(`× ${qty}`, 1240, 352, `600 116px ${mono}`, 'right');
  write(sku, 1240, 446, `500 62px ${mono}`, 'right');
  const random = stream(shipment);
  let x = 60;
  while (x < 1228) {
    const bar = 7 + Math.floor(random() * 3) * 8;
    pen.fillRect(x, 522, Math.min(bar, 1240 - x), 250);
    x += bar + 8 + Math.floor(random() * 3) * 6;
  }
  write(order, 60, 852, `500 56px ${mono}`);
  write('FLOWFORGE', 1240, 852, `700 50px ${sans}`, 'right');
  return canvas;
}

/** Paper fibre, as height. */
export function drawGrain(): HTMLCanvasElement {
  const [canvas, pen] = sheet(512, 512);
  const image = pen.createImageData(512, 512);
  const random = stream('card');
  for (let i = 0; i < image.data.length; i += 4) {
    const value = 118 + random() * 20;
    image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
    image.data[i + 3] = 255;
  }
  pen.putImageData(image, 0, 0);
  pen.globalAlpha = 0.1;
  for (let i = 0; i < 900; i += 1) {
    pen.strokeStyle = random() > 0.5 ? '#fff' : '#000';
    pen.lineWidth = 0.6 + random();
    const [x, y, angle, length] = [random() * 512, random() * 512, random() * Math.PI, 6 + random() * 18];
    pen.beginPath();
    pen.moveTo(x, y);
    pen.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    pen.stroke();
  }
  return canvas;
}

/** The soft dark patch where the parcel meets the table. */
export function drawContact(): HTMLCanvasElement {
  const [canvas, pen] = sheet(560, 490);
  pen.filter = 'blur(26px)';
  pen.fillStyle = 'rgb(18 18 14 / 0.5)';
  pen.fillRect(158, 154, 246, 182);
  return canvas;
}

export function drawCarton(): HTMLCanvasElement {
  const [canvas, pen] = sheet(320, 340);
  pen.fillStyle = '#f7f6f1';
  pen.fillRect(0, 0, 320, 340);
  pen.fillStyle = LIME;
  pen.fillRect(0, 250, 320, 34);
  pen.fillStyle = INK;
  pen.translate(118, 78);
  pen.scale(84 / 24, 84 / 24);
  pen.fill(new Path2D('M4 3h17l-3.2 5H8.6v3H17l-3.2 5H8.6v5H4z'));
  return canvas;
}
