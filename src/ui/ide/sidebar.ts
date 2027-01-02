// The files of the sketch, and what every pin of the board does right now.
import { fileNameProblem, fileNames, MAIN_FILE, type Files } from '../../code/sketch';
import type { ControllerDef } from '../../parts/types';
import { voltsText, type PinState, type PinStates } from '../../sim/model';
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
      // The editor gets the focus now, and this key would type a new line in it.
      event.preventDefault();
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
  /** `states` is undefined while the board is off. */
  function showPins(
    { gpio, led }: ControllerDef,
    states: PinStates | undefined,
    voltsOn: (leg: string) => number | null,
  ) {
    const entries: [pin: string, number: number][] = [...Object.entries(gpio), ['LED', led.gpio]];
    const rows = entries.map(([pin, number]) => ({
      pin,
      number,
      ...pinText(pin, states?.[pin], () => voltsOn(pin)),
    }));
    const key = JSON.stringify(rows);
    if (key === shownPins) return;
    shownPins = key;
    pins.replaceChildren(
      ...rows.map(({ pin, number, text, isHigh, title }) => {
        const row = el(
          'li',
          { className: isHigh ? 'high' : '', title },
          el('b', { textContent: pin }),
          el('span', { textContent: `GPIO ${number}` }),
          el('em', { textContent: text }),
        );
        row.onpointerenter = () => actions.pointAt(pin);
        row.onpointerleave = () => actions.pointAt(null);
        return row;
      }),
    );
  }

  return { box, showFiles, showPins, addFile: () => startNaming(null) };
}

/** What the list says about a pin. An input shows the voltage that it gets. */
function pinText(pin: string, state: PinState | undefined, volts: () => number | null) {
  const isLight = pin === 'LED';
  if (state === undefined) return { text: '–', isHigh: false, title: 'Your code doesn’t use it' };
  if (typeof state === 'number') {
    const title =
      'analogWrite switches it on and off very fast. This is how much of the time it’s on.';
    return { text: `${Math.round(state * 100)}%`, isHigh: true, title };
  }
  if (state === 'high') return { text: isLight ? 'ON' : 'HIGH', isHigh: true, title: '' };
  if (state === 'low' || isLight)
    return { text: isLight ? 'OFF' : 'LOW', isHigh: false, title: '' };
  const now = volts();
  return now === null
    ? {
        text: 'IN loose',
        isHigh: false,
        title: 'Your code reads it, but nothing holds it at + or −',
      }
    : { text: `IN ${voltsText(now)}`, isHigh: false, title: 'Your code reads it' };
}
