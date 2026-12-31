// The details panel for a part, either one on the board (item) or a bin in the tray.
import type { Item } from '../board/circuit';
import { locName } from '../board/locate';
import { partDef } from '../parts';
import type { ChoiceOption, PartDef, SliderOption } from '../parts/types';
import { ampsText, voltsText } from '../sim/model';
import { whyDark } from '../sim/why-dark';
import type { App } from './app';
import { settingSlider } from './slider';
import { el, paragraph, row, titled, toast } from './dom';
import type { Interaction } from './interaction';
import { turntable } from './turntable';

/** With more pins than this, the list of legs becomes one line. Own parts always show the names given. */
const MAX_LISTED_PINS = 16;
const MAX_QUANTITY = 999;

export interface PanelContent {
  elements: HTMLElement[];
  /** Refreshes the numbers without rebuilding the panel. */
  update?(): void;
}

export function partPanel(app: App, act: Interaction, def: PartDef, item?: Item): PanelContent {
  const title = el('h2', { textContent: def.name });
  if (def.comingIn) {
    const soon = `You can’t place this one yet. It’s coming in phase ${def.comingIn}.`;
    return { elements: [title, paragraph('What it does', def.info.what), note(soon)] };
  }

  const model = turntable(app.studio, def, item?.props ?? def.props ?? {});
  requestAnimationFrame(model.draw);
  const now = item && def.sim && def.sim.model !== 'header' ? readings(app, def, item) : null;
  const settings = item ? (def.options ?? []).map(option => setting(app, def, item, option)) : [];
  const elements = [
    title,
    ...(now ? [now.box] : []),
    ...settings.map(({ box }) => box),
    model.box,
    ...(item ? [] : [placeButton(act, def)]),
    el('p', { textContent: def.info.what }),
    paragraph('Does direction matter?', def.info.direction),
    paragraph('How to use it', def.info.howTo),
    titled('Its legs', legList(app, act, def, item, model.labels)),
  ];
  if (def.info.check)
    elements.push(
      el('div', { className: 'note check' }, paragraph('Check your part', def.info.check)),
    );
  if (!def.sim)
    elements.push(note('Not simulated. You can build with it, but it does nothing here.'));
  if (!item) elements.push(quantityField(app, def));
  if (!item && def.own)
    elements.push(
      row(
        el('button', {
          className: 'danger',
          textContent: 'Delete this part',
          onclick: () => app.removeOwnPart(def),
        }),
      ),
    );
  const update = () => {
    now?.update();
    for (const { update } of settings) update?.();
  };
  return { elements, update };
}

const note = (text: string) => el('p', { className: 'note', textContent: text });

const placeButton = (act: Interaction, def: PartDef) =>
  row(
    el('button', {
      className: 'primary',
      textContent: def.legs === 'wire' ? 'Draw a wire' : 'Place it on the board',
      onclick: () => act.carry(def, false),
    }),
  );

function readings(app: App, def: PartDef, item: Item) {
  const amps = el('b');
  const volts = el('b');
  const text = el('p');
  const box = el(
    'div',
    { className: 'now' },
    amps,
    volts,
    el('span', { textContent: def.controller ? 'Current from USB' : 'Current through it' }),
    el('span', { textContent: voltageLabel(def) }),
    text,
  );
  function update() {
    const reading = app.sim.readings.get(item.id);
    amps.textContent = reading ? ampsText(Math.abs(reading.amps)) : '?';
    if (!reading) volts.textContent = '?';
    else if (reading.volts === null) volts.textContent = 'None';
    else
      volts.textContent = voltsText(def.legs === 'wire' ? reading.volts : Math.abs(reading.volts));
    text.textContent = explanation(app, def, item);
    text.hidden = !text.textContent;
  }
  return { box, update };
}

function voltageLabel(def: PartDef): string {
  if (def.legs === 'wire') return 'Voltage on it';
  if (def.controller) return 'On its 3V3 pin';
  return def.sim!.model === 'power-module' ? 'Voltage going in' : 'Voltage across it';
}

function explanation(app: App, def: PartDef, item: Item): string {
  if (!app.sim.ok) return 'The simulation didn’t find an answer.';
  const reading = app.sim.readings.get(item.id);
  if (!reading) return '';
  const sentences = [reading.text];
  if (def.sim!.model === 'led' && !reading.light)
    sentences.push(whyDark(app.items, partDef, item.id, app.sim, app.conditions));
  else if (reading.volts === null && def.sim!.model !== 'power-module')
    sentences.push('Not connected to power.');
  return sentences.filter(Boolean).join(' ');
}

function setting(
  app: App,
  def: PartDef,
  item: Item,
  option: ChoiceOption | SliderOption,
): { box: HTMLElement; update?(): void } {
  if ('slider' in option) return settingSlider(app, def, item.id, option);
  return { box: choiceButtons(app, def, item, option) };
}

function choiceButtons(app: App, def: PartDef, item: Item, { prop, label, choices }: ChoiceOption) {
  const current = item.props[prop] ?? def.props?.[prop];
  const buttons = choices.map(choice => {
    const button = el('button', {
      textContent: choice.label,
      onclick: () => app.setProp(item.id, prop, choice.value),
    });
    button.setAttribute('aria-pressed', String(choice.value === current));
    return button;
  });
  return el('div', { className: 'choice' }, el('h3', { textContent: label }), row(...buttons));
}

function legList(
  app: App,
  act: Interaction,
  def: PartDef,
  item: Item | undefined,
  labels: HTMLElement[],
): HTMLElement {
  const entry = (name: string, info: string) =>
    el('div', {}, el('dt', { textContent: name }), el('dd', { textContent: info }));
  const list = el('dl', { className: 'legs' });
  if (def.pins.length > MAX_LISTED_PINS && !def.own) {
    list.append(entry(`Pins 1 to ${def.pins.length}`, def.pins[0]!.info));
    return list;
  }

  def.pins.forEach((pin, i) => {
    const loc = item?.holes[i];
    const name = loc ? `${pin.name} is in ${locName(loc, app.items, partDef)}` : pin.name;
    const line = entry(name, pin.info);
    line.onpointerenter = () => {
      labels[i]?.classList.add('on');
      if (loc) act.pointAt(loc);
    };
    line.onpointerleave = () => {
      labels[i]?.classList.remove('on');
      if (loc) act.pointAt(null);
    };
    list.append(line);
  });
  return list;
}

function quantityField(app: App, def: PartDef): HTMLElement {
  const input = el('input', {
    type: 'number',
    min: '0',
    max: String(MAX_QUANTITY),
    value: String(app.quantity(def)),
  });
  input.setAttribute('aria-label', 'How many you own');
  input.onchange = () => {
    const quantity = Math.round(Number(input.value));
    const isValid = input.value.trim() !== '' && quantity >= 0 && quantity <= MAX_QUANTITY;
    if (isValid) app.setQuantity(def, quantity);
    else {
      toast(`Type a number from 0 to ${MAX_QUANTITY}.`);
      input.value = String(app.quantity(def));
    }
  };
  const title = def.cutFrom
    ? `How many ${def.cutFrom.perWhole}-pin strips you own`
    : 'How many you own';
  return titled(title, input);
}
