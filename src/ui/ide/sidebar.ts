// The files of the sketch, and what every pin of the board does right now.
import { fileNameProblem, fileNames, MAIN_FILE, type Files } from '../../code/sketch';
import type { ControllerDef } from '../../parts/types';
import type { PinStates } from '../../sim/model';
import { el } from '../dom';
import { icon } from '../icons';

interface Actions {
  open(file: string): void;
  add(name: string): void;
  rename(file: string, name: string): void;
  remove(file: string): void;
  /** Shows on the bench where a pin is. null = none. */
  pointAt(pin: string | null): void;
}

export function toolButton(name: string, label: string, onclick: () => void) {
  const button = el('button', { className: 'tool', title: label, onclick }, icon(name));
  button.setAttribute('aria-label', label);
  return button;
}

/** The mark in front of a file's name. */
export const fileBadge = (name: string) => {
  const kind = name.split('.').at(-1)!;
  return el('i', { className: `badge ${kind}`, textContent: { ino: '∞', h: 'h' }[kind] ?? 'C+' });
};

export function sidebar(actions: Actions) {
  const files = el('ul', { className: 'files' });
  const pins = el('ul', { className: 'pins' });
  const newFile = toolButton('plus', 'New file', () => startNaming(null));
  const box = el(
    'nav',
    { className: 'ide-side' },
    el('div', { className: 'side-head' }, el('h3', { textContent: 'Sketch' }), newFile),
    files,
    el('div', { className: 'side-head' }, el('h3', { textContent: 'Pins' })),
    pins,
  );
  box.setAttribute('aria-label', 'Files and pins');

  let shown: Files = {};
  let active = '';
  let isNaming = false;

  /** A text box in the list, for the name of a new file or of one that is there. */
  function startNaming(file: string | null) {
    isNaming = true;
    const input = el('input', { value: file ?? '', placeholder: 'motor.h', spellcheck: false });
    input.setAttribute('aria-label', 'File name');
    const problem = el('p', { className: 'name-problem', hidden: true });
    const entry = el('li', { className: 'naming' }, input, problem);
    const row = file && [...files.children][fileNames(shown).indexOf(file)];
    if (row) row.replaceWith(entry);
    else files.append(entry);

    const reasonAgainst = () => {
      const name = input.value.trim();
      const { [file ?? '']: _, ...others } = shown;
      return name === file ? null : fileNameProblem(name, others);
    };
    const finish = () => {
      isNaming = false;
      showFiles(shown, active);
    };
    input.oninput = () => {
      const reason = input.value.trim() ? reasonAgainst() : null;
      problem.textContent = reason;
      problem.hidden = !reason;
    };
    input.onkeydown = event => {
      if (event.key === 'Escape') finish();
      if (event.key !== 'Enter') return;
      const reason = reasonAgainst();
      problem.textContent = reason;
      problem.hidden = !reason;
      if (reason) return;
      const name = input.value.trim();
      isNaming = false;
      if (!file) actions.add(name);
      else if (name === file) finish();
      else actions.rename(file, name);
    };
    input.onblur = () => {
      if (isNaming) finish();
    };
    input.focus();
    const dot = input.value.lastIndexOf('.');
    input.setSelectionRange(0, dot < 0 ? input.value.length : dot);
  }

  function fileRow(name: string) {
    const open = el(
      'button',
      { className: 'file', onclick: () => actions.open(name) },
      fileBadge(name),
      name,
    );
    open.setAttribute('aria-current', String(name === active));
    if (name === MAIN_FILE) return el('li', {}, open);
    open.ondblclick = () => startNaming(name);
    return el(
      'li',
      {},
      open,
      toolButton('rename', `Rename ${name}`, () => startNaming(name)),
      toolButton('bin', `Delete ${name}`, () => actions.remove(name)),
    );
  }
  function showFiles(now: Files, open: string) {
    shown = now;
    active = open;
    if (!isNaming) files.replaceChildren(...fileNames(now).map(fileRow));
  }

  let shownPins = '';
  function showPins({ gpio, led }: ControllerDef, states: PinStates | undefined, isOn: boolean) {
    const entries: [pin: string, number: number][] = [...Object.entries(gpio), ['LED', led.gpio]];
    const stateOf = (pin: string) => {
      const state = isOn ? states?.[pin] : undefined;
      if (pin === 'LED') return state && (state === 'high' ? 'on' : 'off');
      return state;
    };
    const key = JSON.stringify([entries, entries.map(([pin]) => stateOf(pin))]);
    if (key === shownPins) return;
    shownPins = key;
    pins.replaceChildren(
      ...entries.map(([pin, number]) => {
        const state = stateOf(pin);
        const isLit = state === 'high' || state === 'on';
        const row = el(
          'li',
          { className: isLit ? 'high' : '' },
          el('b', { textContent: pin }),
          el('span', { textContent: `GPIO ${number}` }),
          el('em', { textContent: state?.toUpperCase() ?? '–' }),
        );
        row.onpointerenter = () => actions.pointAt(pin);
        row.onpointerleave = () => actions.pointAt(null);
        return row;
      }),
    );
  }

  return { box, showFiles, showPins, addFile: () => startNaming(null) };
}
