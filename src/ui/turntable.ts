// A part up close, which you can turn with the mouse. Its legs carry their names.
import type { PartDef, Props } from '../parts/types';
import type { Studio } from '../view/studio';
import { el } from './dom';

const MAX_LABELED_PINS = 8;
const SHARPNESS = 2;
const LOWEST_TILT = -0.1;
const HIGHEST_TILT = 1.45;

// Kept when another part is shown, so the view doesn't jump back.
let yaw = 0.5;
let tilt = 0.3;

export function turntable(studio: Studio, def: PartDef, props: Props) {
  const canvas = el('canvas');
  const labels = legLabels(def);
  const box = el('div', { className: 'turn', title: 'Drag to turn it' }, canvas, ...labels);

  function draw() {
    const { clientWidth: width, clientHeight: height } = box;
    if (!width) return; // the panel was closed in the meantime
    const size = { width: width * SHARPNESS, height: height * SHARPNESS };
    const legEnds = studio.show(def, props, canvas, size, { yaw, tilt });

    // Labels lean away from the middle, so close legs don't cover each other's names.
    const middle = legEnds.reduce((sum, end) => sum + end.x, 0) / legEnds.length;
    labels.forEach((label, i) => {
      const end = legEnds[i]!;
      const isLeft = Math.abs(end.x - middle) < 0.002 ? i % 2 === 0 : end.x < middle;
      const labelWidth = label.offsetWidth;
      const wanted = end.x * width + (isLeft ? 6 - labelWidth : -6);
      const x = Math.min(width - labelWidth - 6, Math.max(6, wanted));
      const y = Math.min(height - 26, end.y * height + 4);
      label.style.transform = `translate(${x}px,${y}px)`;
    });
  }

  let last: PointerEvent | null = null;
  box.onpointerdown = event => {
    last = event;
    box.setPointerCapture(event.pointerId);
  };
  box.onpointermove = event => {
    if (!last) return;
    yaw -= (event.clientX - last.clientX) * 0.012;
    tilt += (event.clientY - last.clientY) * 0.01;
    tilt = Math.min(HIGHEST_TILT, Math.max(LOWEST_TILT, tilt));
    last = event;
    draw();
  };
  box.onpointerup = box.onpointercancel = () => {
    last = null;
  };
  return { box, labels, draw };
}

function legLabels(def: PartDef): HTMLElement[] {
  if (def.pins.length > MAX_LABELED_PINS || def.legs === 'plug') return [];
  return def.pins.map(pin => el('span', { textContent: pin.short ?? shortName(pin.name) }));
}
/** "Leg A1" becomes "A1", and "Front + leg" becomes "+". */
const shortName = (name: string) =>
  name.replace(/^Leg /, '').replace(/^(Front|Back) (.) leg/, '$2');
