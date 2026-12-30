import { icon } from './icons';
export const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;

/** Makes an element. Text is always set as text, never as HTML, because names can come from imported files. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}
export function key(
  iconName: string,
  label: string,
  onclick: () => void,
  className = '',
  title = '',
) {
  return el('button', { onclick, className, title }, icon(iconName), label);
}
export function closeKey(onclick: () => void) {
  const b = el('button', { className: 'close', onclick, title: 'Close' }, icon('close'));
  b.setAttribute('aria-label', 'Close');
  return b;
}

let timer = 0;
export function toast(text: string, ms = 4500) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    t.hidden = true;
  }, ms);
}

export function hideToast() {
  $('toast').hidden = true;
}

export const WIRE_COLORS: [name: string, color: string][] = [
  ['Red', '#d92b2b'],
  ['Black', '#17191b'],
  ['Blue', '#2456c8'],
  ['Green', '#1f9a45'],
  ['Yellow', '#f2c21b'],
  ['Orange', '#f07818'],
  ['White', '#f0f0ec'],
  ['Purple', '#7d3cb5'],
];
export function swatches(current: string, pick: (color: string) => void) {
  return WIRE_COLORS.map(([name, color]) => {
    const b = el('button', { className: 'swatch', title: name, onclick: () => pick(color) });
    b.style.background = color;
    b.setAttribute('aria-label', `${name} wire`);
    b.setAttribute('aria-pressed', String(color === current));
    return b;
  });
}
