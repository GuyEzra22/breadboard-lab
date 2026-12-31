// The window where the person adds a part they own that isn't in the kit.
import { newId } from '../board/circuit';
import { partDef } from '../parts';
import { checkOwnPart, OWN_LED_COLORS, ownPartDef, type OwnKind } from '../parts/own';
import type { App } from './app';
import { $, capitalized, closeButton, closeOnBackdrop, el, row, spacer, toast } from './dom';

interface Fields {
  boxes: HTMLElement[];
  /** What was filled in so far. */
  read(): object;
}

const KINDS: [kind: OwnKind, label: string][] = [
  ['resistor', 'Resistor'],
  ['led', 'LED'],
  ['electrolytic', 'Capacitor, round can'],
  ['ceramic', 'Capacitor, flat disc'],
  ['other', 'Something else'],
];

const field = (label: string, ...inputs: HTMLElement[]) =>
  el('label', { className: 'field' }, label, el('span', { className: 'row' }, ...inputs));
const numberInput = (value: string) =>
  el('input', { type: 'number', min: '0', step: 'any', value });
function unitPicker(units: [label: string, factor: number][]) {
  const options = units.map(([label, factor]) =>
    el('option', { textContent: label, value: String(factor) }),
  );
  const picker = el('select', {}, ...options);
  picker.setAttribute('aria-label', 'Unit');
  return picker;
}
/** 4.7 times 1000 is 4700.000000000001 for a computer. */
const times = (input: HTMLInputElement, unit: HTMLSelectElement) =>
  Number((Number(input.value) * Number(unit.value)).toPrecision(12));

const FIELDS: Record<OwnKind, () => Fields> = {
  resistor() {
    const value = numberInput('470');
    const unit = unitPicker([
      ['ohm', 1],
      ['K ohm', 1e3],
      ['M ohm', 1e6],
    ]);
    return { boxes: [field('Value', value, unit)], read: () => ({ ohms: times(value, unit) }) };
  },
  led() {
    const options = Object.keys(OWN_LED_COLORS).map(color =>
      el('option', { textContent: capitalized(color), value: color }),
    );
    const color = el('select', {}, ...options);
    return { boxes: [field('Color', color)], read: () => ({ color: color.value }) };
  },
  electrolytic() {
    const microfarads = numberInput('47');
    const volts = numberInput('25');
    return {
      boxes: [field('uF printed on it', microfarads), field('Voltage printed on it', volts)],
      read: () => ({ microfarads: Number(microfarads.value), volts: Number(volts.value) }),
    };
  },
  ceramic() {
    const value = numberInput('10');
    const unit = unitPicker([
      ['nF', 1e3],
      ['pF', 1],
      ['uF', 1e6],
    ]);
    return {
      boxes: [field('Value', value, unit)],
      read: () => ({ picofarads: times(value, unit) }),
    };
  },
  other() {
    const id = newId();
    const name = el('input', { type: 'text', maxLength: 40, placeholder: 'Motion sensor' });
    const what = el('input', {
      type: 'text',
      maxLength: 300,
      placeholder: 'Notices when someone walks by',
    });
    const legs = el('input', { type: 'text', placeholder: 'VCC, OUT, GND' });
    const rows = el(
      'select',
      {},
      el('option', { value: '1', textContent: 'In one row' }),
      el('option', { value: '2', textContent: 'In two rows, like a chip' }),
    );
    return {
      boxes: [
        el('p', {
          className: 'note',
          textContent:
            'The app can’t simulate a part it doesn’t know. You can place it and connect wires to it, but it does nothing.',
        }),
        field('Name', name),
        field('What it does', what),
        field('Names of its legs, in order, with commas between them', legs),
        field('How its legs stand', rows),
      ],
      read: () => ({
        id,
        name: name.value,
        what: what.value,
        legs: legs.value.split(',').map(leg => leg.trim()),
        rows: Number(rows.value),
      }),
    };
  },
};

/** Returns a function that opens the window. */
export function ownPartForm(app: App) {
  const dialog = $<HTMLDialogElement>('own-part');
  closeOnBackdrop(dialog);

  return () => {
    let kind: OwnKind = 'resistor';
    let fields = FIELDS[kind]();
    const details = el('div', { className: 'fields' });
    const quantity = numberInput('1');
    const problem = el('p', { className: 'problem', hidden: true });
    problem.setAttribute('role', 'alert');

    const kindButtons = KINDS.map(([id, label]) =>
      el('button', { type: 'button', textContent: label, onclick: () => show(id) }),
    );
    function show(next: OwnKind) {
      kind = next;
      fields = FIELDS[kind]();
      details.replaceChildren(...fields.boxes);
      problem.hidden = true;
      kindButtons.forEach((button, i) =>
        button.setAttribute('aria-pressed', String(KINDS[i]![0] === kind)),
      );
    }
    function refuse(text: string) {
      problem.textContent = text;
      problem.hidden = false;
    }
    function submit() {
      const own = checkOwnPart({ kind, quantity: Number(quantity.value), ...fields.read() });
      if (typeof own === 'string') return refuse(own);
      const def = ownPartDef(own);
      const twin = own.kind === 'resistor' ? partDef(`resistor-${own.ohms}`) : undefined;
      const existing = twin ?? app.ownPart(def.id);
      if (existing)
        return refuse(
          `You already have this one: ${existing.name}. Click its bin to change how many you own.`,
        );
      const isSaved = app.addOwnParts([own]);
      dialog.close();
      app.select({ type: 'part', id: def.id });
      if (isSaved) toast(`${def.name} is in your tray now.`);
    }

    const form = el(
      'form',
      { method: 'dialog' },
      row(
        el('h2', { textContent: 'Add your own part' }),
        spacer(),
        closeButton(() => dialog.close()),
      ),
      el(
        'div',
        { className: 'choice' },
        el('h3', { textContent: 'What is it?' }),
        row(...kindButtons),
      ),
      details,
      field('How many you own', quantity),
      problem,
      row(el('button', { className: 'primary', textContent: 'Add it to my parts' })),
    );
    form.onsubmit = event => {
      event.preventDefault();
      submit();
    };
    form.querySelector<HTMLButtonElement>('.close')!.type = 'button';
    show(kind);
    dialog.replaceChildren(form);
    dialog.showModal();
  };
}
