// The parts tray: one bin per part, with a pile that shrinks as you use them.
import { PARTS } from '../parts';
import type { PartDef } from '../parts/types';
import type { App } from './app';
import { $, el } from './dom';
import type { Interaction } from './interaction';

const W = 284;
const H = 208;

export function tray(app: App, act: Interaction) {
  const list = $('list');
  const search = $<HTMLInputElement>('search');
  const jump = $('jump');
  const categories = [...new Set(PARTS.map(def => def.category))];
  const waiting = new Map<string, () => void>();
  const bins = PARTS.map(def => {
    const count = el('span', { className: 'left' });
    const canvas = el('canvas', { width: W, height: H });
    const button = el('button', { className: def.comingIn ? 'bin soon' : 'bin', title: def.name });
    button.dataset.part = def.id;
    if (def.comingIn) {
      count.textContent = `Coming in phase ${def.comingIn}`;
      button.append(def.name, count);
    } else
      button.append(
        canvas,
        el(
          'span',
          { className: 'strip' },
          el('span', { className: 'name', textContent: def.name.replace(/^Resistor (.*)$/, '$1') }),
          count,
        ),
      );
    return { def, b: button, count, canvas, drawnFor: -1 };
  });
  const empty = el('p', {
    className: 'empty',
    textContent: 'No parts match. Try a shorter word.',
    hidden: true,
  });
  list.append(...bins.map(x => x.b), empty);

  const jumps = categories.map(c =>
    el('button', {
      textContent: c,
      onclick: () => {
        search.value = '';
        filter();
        const first = bins.find(x => x.def.category === c)!.b;
        list.scrollTo({
          left: first.offsetLeft - 16,
          behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
        });
      },
    }),
  );
  jump.append(...jumps);

  function where() {
    const edge = list.scrollLeft + 60;
    const end = list.scrollLeft + list.clientWidth >= list.scrollWidth - 4;
    const shown = bins.filter(x => !x.b.hidden);
    const now = (
      end && list.scrollLeft > 0
        ? shown.at(-1)
        : (shown.filter(x => x.b.offsetLeft <= edge).at(-1) ?? shown[0])
    )?.def.category;
    jumps.forEach((button, i) =>
      button.setAttribute('aria-current', String(categories[i] === now)),
    );
  }
  function filter() {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    let last = '';
    for (const { def, b } of bins) {
      b.hidden = !words.every(w =>
        `${def.name} ${def.category} ${def.keywords ?? ''}`.toLowerCase().includes(w),
      );
      b.classList.toggle('start', !b.hidden && !!last && def.category !== last);
      if (!b.hidden) last = def.category;
    }
    empty.hidden = bins.some(x => !x.b.hidden);
    where();
  }
  function draw() {
    for (const x of bins) {
      const { def } = x;
      if (def.comingIn) continue;
      const left = app.left(def);
      x.count.textContent =
        def.owned === false && left > 0
          ? 'to buy'
          : left < 0
            ? `${-left} too many`
            : left === 0
              ? 'none left'
              : `${left} left`;
      x.b.classList.toggle('none', left <= 0);
      x.b.classList.toggle('sel', app.selection?.type === 'part' && app.selection.id === def.id);
      const shown = Math.min(16, Math.max(0, left));
      if (shown !== x.drawnFor)
        waiting.set(def.id, () => {
          x.drawnFor = shown;
          app.studio.pile(def, shown || 1, x.canvas, W, H);
        });
    }
  }
  /** Draws a few waiting piles each frame, so the 3D view never stutters. */
  function work(limit = 1) {
    for (const [id, job] of [...waiting].slice(0, limit)) {
      waiting.delete(id);
      job();
    }
  }
  (function loop() {
    if (waiting.size) work();
    requestAnimationFrame(loop);
  })();

  // Drag a part out of its bin, or click the bin to read about it.
  let press: { def: PartDef; x: number; y: number } | null = null;
  let dragged = false;
  const at = (t: EventTarget | null) =>
    bins.find(x => x.b === (t as HTMLElement).closest?.('.bin'));
  list.addEventListener('pointerdown', event => {
    const x = at(event.target);
    dragged = false;
    if (x && event.button === 0 && !x.def.comingIn)
      press = { def: x.def, x: event.clientX, y: event.clientY };
  });
  addEventListener('pointermove', event => {
    if (!press || Math.hypot(event.clientX - press.x, event.clientY - press.y) < 6) return;
    const { def } = press;
    press = null;
    dragged = true;
    act.carry(def, true, bins.find(x => x.def === def)!.canvas);
  });
  addEventListener('pointerup', () => {
    press = null;
  });
  list.addEventListener('click', event => {
    const x = at(event.target);
    if (!x || dragged) return;
    app.sound.play('tap');
    act.cancel();
    app.select({ type: 'part', id: x.def.id });
  });
  list.addEventListener('dblclick', event => {
    const x = at(event.target);
    if (x) act.carry(x.def, false);
  });
  list.addEventListener(
    'wheel',
    event => {
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
        list.scrollLeft += event.deltaY;
        event.preventDefault();
      }
    },
    { passive: false },
  );
  list.addEventListener('scroll', where, { passive: true });
  search.oninput = () => {
    list.scrollLeft = 0;
    filter();
  };

  app.onChange(draw);
  draw();
  work(9);
  filter();
  return {
    /** Points at the bin the guide wants next. */
    point(partId: string | null) {
      for (const x of bins) x.b.classList.toggle('next', x.def.id === partId);
      const x = bins.find(x => x.def.id === partId);
      if (x) {
        search.value = '';
        filter();
        list.scrollTo({ left: x.b.offsetLeft - list.clientWidth / 2 + 70, behavior: 'smooth' });
      }
    },
  };
}
