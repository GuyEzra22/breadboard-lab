// The open files of a sketch, above the editor.
import { MAIN_FILE } from '../../code/sketch';
import { el } from '../dom';
import { fileBadge, toolButton } from './sidebar';

interface Actions {
  /** Shows this file in the editor. */
  open(name: string): void;
  /** One was closed, and another one is still shown. */
  closed(): void;
  /** True when the board doesn't have this version of the file yet. */
  isNew(name: string): boolean;
}

export function fileTabs({ open, closed, isNew }: Actions) {
  const box = el('div', { className: 'ide-tabs' });
  box.setAttribute('role', 'tablist');
  let active = MAIN_FILE;
  let names = [MAIN_FILE];

  function close(name: string) {
    const index = names.indexOf(name);
    names = names.filter(other => other !== name);
    if (!names.length) names = [MAIN_FILE];
    if (active === name) open(names[Math.max(0, index - 1)]!);
    else closed();
  }

  function tab(name: string) {
    const isChanged = isNew(name);
    const label = el(
      'button',
      {
        onclick: () => open(name),
        title: isChanged ? `${name}: changed since the last upload` : name,
      },
      fileBadge(name),
      name,
      ...(isChanged ? [el('i', { className: 'changed' })] : []),
    );
    label.setAttribute('role', 'tab');
    label.setAttribute('aria-selected', String(name === active));
    const whole = el('div', { className: name === active ? 'tab on' : 'tab' }, label);
    if (names.length > 1) whole.append(toolButton('close', `Close ${name}`, () => close(name)));
    return whole;
  }

  return {
    box,
    active: () => active,
    add(name: string) {
      if (!names.includes(name)) names = [...names, name];
      active = name;
    },
    remove(name: string) {
      if (names.includes(name)) close(name);
    },
    rename(name: string, newName: string) {
      names = names.map(other => (other === name ? newName : other));
      if (active === name) active = newName;
    },
    reset() {
      active = MAIN_FILE;
      names = [MAIN_FILE];
    },
    show: () => box.replaceChildren(...names.map(tab)),
  };
}
