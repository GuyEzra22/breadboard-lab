// The parts tray: one bin per part, with a pile that shrinks as you use them.
import { PARTS } from '../parts';
import type { PartDef } from '../parts/types';
import type { App } from './app';
import { $, el } from './dom';
import type { Interaction } from './interaction';

const PICTURE = { width: 284, height: 208 };
const BIGGEST_PILE = 16;
const DRAG_DISTANCE = 6;

interface Bin {
  def: PartDef;
  button: HTMLButtonElement;
  count: HTMLElement;
  canvas: HTMLCanvasElement;
  pileSize: number;
}

export function tray(app: App, act: Interaction) {
  const list = $('list');
  const search = $<HTMLInputElement>('search');
  let bins: Bin[] = [];
  let categories: string[] = [];
  let categoryButtons: HTMLButtonElement[] = [];
  const noMatch = el('p', {
    className: 'empty',
    textContent: 'No parts match. Try a shorter word.',
    hidden: true,
  });

  /** Parts can be added and deleted while the app runs. */
  function updateBins() {
    const isSame = bins.length === PARTS.length && bins.every(({ def }, i) => def === PARTS[i]);
    if (isSame) return;
    const known = new Map(bins.map(bin => [bin.def, bin]));
    bins = PARTS.map(def => known.get(def) ?? makeBin(def));
    list.replaceChildren(...bins.map(bin => bin.button), noMatch);
    categories = [...new Set(PARTS.map(def => def.category))];
    categoryButtons = categories.map(categoryButton);
    $('jump').replaceChildren(...categoryButtons);
    filter();
  }

  // ---------- counts and piles
  const waitingPiles = new Map<Bin, number>();

  function updateCounts() {
    updateBins();
    for (const bin of bins) {
      const { def, button } = bin;
      if (def.comingIn) continue;
      const left = app.countLeft(def);
      bin.count.textContent = countText(def, left);
      button.classList.toggle('none', left <= 0);
      button.classList.toggle('sel', app.selection?.type === 'part' && app.selection.id === def.id);
      const pileSize = Math.min(BIGGEST_PILE, Math.max(0, left));
      if (pileSize !== bin.pileSize) waitingPiles.set(bin, pileSize);
    }
  }
  function drawPile(bin: Bin) {
    bin.pileSize = waitingPiles.get(bin)!;
    waitingPiles.delete(bin);
    app.studio.pile(bin.def, bin.pileSize || 1, bin.canvas, PICTURE);
  }
  /** One per frame. The bins you can't see wait until the 3D view is still, so it never stutters. */
  function drawWaitingPiles() {
    requestAnimationFrame(drawWaitingPiles);
    if (!waitingPiles.size) return;
    const waiting = [...waitingPiles.keys()];
    const next = waiting.find(isInView) ?? (app.scene.isBusy ? undefined : waiting[0]);
    if (next) drawPile(next);
  }
  function isInView({ button }: Bin) {
    const left = button.offsetLeft - list.scrollLeft;
    return !button.hidden && left < list.clientWidth && left + button.offsetWidth > 0;
  }

  // ---------- search and categories
  function categoryButton(category: string) {
    return el('button', {
      textContent: category,
      onclick: () => {
        clearSearch();
        const first = bins.find(bin => bin.def.category === category)!;
        scrollTo(first.button.offsetLeft - 16);
      },
    });
  }

  function scrollTo(left: number) {
    const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
    list.scrollTo({ left, behavior: reduced ? 'auto' : 'smooth' });
  }
  function clearSearch() {
    search.value = '';
    filter();
  }
  function filter() {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    let lastCategory = '';
    for (const { def, button } of bins) {
      const text = `${def.name} ${def.category} ${def.keywords ?? ''}`.toLowerCase();
      button.hidden = !words.every(word => text.includes(word));
      if (button.hidden) continue;
      button.classList.toggle('start', !!lastCategory && def.category !== lastCategory);
      lastCategory = def.category;
    }
    noMatch.hidden = bins.some(bin => !bin.button.hidden);
    markCategory();
  }

  /** Marks the category the tray is scrolled to. */
  function markCategory() {
    const shown = bins.filter(bin => !bin.button.hidden);
    const passed = shown.filter(bin => bin.button.offsetLeft <= list.scrollLeft + 60);
    const isAtEnd =
      list.scrollLeft > 0 && list.scrollLeft + list.clientWidth >= list.scrollWidth - 4;
    const current = isAtEnd ? shown.at(-1) : (passed.at(-1) ?? shown[0]);
    categoryButtons.forEach((button, i) =>
      button.setAttribute('aria-current', String(categories[i] === current?.def.category)),
    );
  }

  // ---------- mouse: drag a part out of its bin, or click the bin to read about it
  let pressed: { bin: Bin; x: number; y: number } | null = null;
  let wasDragged = false;
  const binUnder = (event: Event) =>
    bins.find(bin => bin.button === (event.target as HTMLElement).closest('.bin'));

  list.addEventListener('pointerdown', event => {
    const bin = binUnder(event);
    wasDragged = false;
    if (bin && event.button === 0 && !bin.def.comingIn)
      pressed = { bin, x: event.clientX, y: event.clientY };
  });
  addEventListener('pointermove', event => {
    if (!pressed) return;
    const { bin, x, y } = pressed;
    if (Math.hypot(event.clientX - x, event.clientY - y) < DRAG_DISTANCE) return;
    pressed = null;
    wasDragged = true;
    act.carry(bin.def, true, true);
  });
  addEventListener('pointerup', () => {
    pressed = null;
  });
  list.addEventListener('click', event => {
    const bin = binUnder(event);
    if (!bin || wasDragged) return;
    app.sound.play('tap');
    act.cancel();
    app.select({ type: 'part', id: bin.def.id });
  });
  list.addEventListener('dblclick', event => {
    const bin = binUnder(event);
    if (bin) act.carry(bin.def, false);
  });
  list.addEventListener(
    'wheel',
    event => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      list.scrollLeft += event.deltaY;
      event.preventDefault();
    },
    { passive: false },
  );
  list.addEventListener('scroll', markCategory, { passive: true });
  search.oninput = () => {
    list.scrollLeft = 0;
    filter();
  };

  app.onChange(updateCounts);
  updateCounts();
  // Behind the loading screen, so the tray slides in with its pictures.
  bins.filter(bin => waitingPiles.has(bin) && isInView(bin)).forEach(drawPile);
  drawWaitingPiles();
  filter();

  return {
    /** Points at the bin the guide wants next. */
    point(partId: string | null) {
      for (const { button, def } of bins) button.classList.toggle('next', def.id === partId);
      const bin = bins.find(({ def }) => def.id === partId);
      if (!bin) return;
      clearSearch();
      scrollTo(bin.button.offsetLeft - list.clientWidth / 2 + 70);
    },
  };
}
export type Tray = ReturnType<typeof tray>;

function makeBin(def: PartDef): Bin {
  const count = el('span', { className: 'left' });
  const canvas = el('canvas', PICTURE);
  const button = el('button', { className: def.comingIn ? 'bin soon' : 'bin', title: def.name });
  button.dataset.part = def.id;
  if (def.comingIn) {
    count.textContent = `Coming in phase ${def.comingIn}`;
    button.append(def.name, count);
  } else {
    const name = el('span', {
      className: 'name',
      textContent: def.name.replace(/^Resistor /, ''),
    });
    button.append(canvas, el('span', { className: 'strip' }, name, count));
  }
  return { def, button, count, canvas, pileSize: -1 };
}

function countText(def: PartDef, left: number): string {
  if (def.owned === false && left > 0) return 'to buy';
  if (left < 0) return `${-left} too many`;
  return left === 0 ? 'none left' : `${left} left`;
}
