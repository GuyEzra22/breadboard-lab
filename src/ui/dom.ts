import { WIRE_COLORS } from '../parts/wire-colors';
import { icon } from './icons';

export const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;

/** Makes an element. Text is always set as text, never as HTML, because names can come from imported files. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

export const row = (...children: (Node | string)[]) => el('div', { className: 'row' }, ...children);
export const spacer = () => el('span', { className: 'grow' });
export const titled = (title: string, ...content: (Node | string)[]) =>
  el('div', {}, el('h3', { textContent: title }), ...content);
export const paragraph = (title: string, text: string) =>
  titled(title, el('p', { textContent: text }));

export const countText = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? '' : 's'}`;
export const capitalized = (text: string) => text[0]!.toUpperCase() + text.slice(1);

interface IconButton {
  icon: string;
  label: string;
  onclick(): void;
  className?: string;
  title?: string;
}
export const iconButton = ({
  icon: name,
  label,
  onclick,
  className = '',
  title = '',
}: IconButton) => el('button', { onclick, className, title }, icon(name), label);

export function closeButton(onclick: () => void) {
  const button = el('button', { className: 'close', onclick, title: 'Close' }, icon('close'));
  button.setAttribute('aria-label', 'Close');
  return button;
}

/** Closes a dialog when the person clicks outside it. A drag that only ends outside doesn't count. */
export function closeOnBackdrop(dialog: HTMLDialogElement) {
  const isOutside = ({ target, clientX: x, clientY: y }: MouseEvent) => {
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return target === dialog && (x < left || x > right || y < top || y > bottom);
  };
  let startedOutside = false;
  dialog.onpointerdown = event => {
    startedOutside = isOutside(event);
  };
  dialog.onclick = event => {
    if (startedOutside && isOutside(event)) dialog.close();
  };
}

let toastTimer = 0;
export function toast(text: string, ms = 4500) {
  const box = $('toast');
  box.textContent = text;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(hideToast, ms);
}
export function hideToast() {
  $('toast').hidden = true;
}

export function swatches(current: string, pick: (color: string) => void) {
  return WIRE_COLORS.map(([name, color]) => {
    const button = el('button', { className: 'swatch', title: name, onclick: () => pick(color) });
    button.style.background = color;
    button.setAttribute('aria-label', `${name} wire`);
    button.setAttribute('aria-pressed', String(color === current));
    return button;
  });
}
