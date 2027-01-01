// Lets you pick up the whole board and turn it, when a part on it can feel that.
import {
  combine,
  feltAxes,
  FLAT,
  fromAngles,
  inverse,
  toAngles,
  type Direction,
  type Turn,
} from '../board/turn';
import { partDef } from '../parts';
import type { App } from './app';
import { $, el, iconButton, row } from './dom';
import type { Interaction } from './interaction';

/** In the order of the axes. */
const SLIDERS = [
  { name: 'X', most: 180 },
  { name: 'Y', most: 90 },
  { name: 'Z', most: 180 },
];

export function boardTurner(app: App, act: Interaction) {
  const box = $('turner');
  const axes = () => feltAxes(app.items, partDef) ?? FLAT;
  let shownTurn: Turn | null = null;

  const sliders = SLIDERS.map(({ name, most }) => {
    const words = el('output');
    const input = el('input', {
      type: 'range',
      min: String(-most),
      max: String(most),
      oninput: () => slide(),
    });
    input.setAttribute('aria-label', `Turn the board around ${name}`);
    const label = el('label', { className: `axis-${name}` }, el('b', { textContent: name }));
    label.append(input, words);
    return { input, words, label };
  });
  const write = () => {
    for (const { input, words } of sliders) words.textContent = `${input.value}°`;
  };
  function slide() {
    const angles = sliders.map(({ input }) => Number(input.value)) as [...Direction];
    // The same turn can be written with other angles. Keep the ones on the sliders.
    shownTurn = combine(combine(axes(), fromAngles(angles)), inverse(axes()));
    write();
    app.hold(shownTurn);
  }

  const pickUp = iconButton({
    icon: 'turn',
    label: 'Pick up the board',
    className: 'primary',
    title: 'Turn it, and the motion sensor feels it',
    onclick: () => act.holdBoard(),
  });
  const controls = el(
    'div',
    { className: 'held' },
    ...sliders.map(({ label }) => label),
    row(
      el('button', { textContent: 'Lay it flat', onclick: () => app.hold(FLAT) }),
      el('button', {
        textContent: 'Put it down',
        className: 'primary',
        onclick: () => act.cancel(),
      }),
    ),
  );
  box.append(pickUp, controls);

  app.onReadings(() => {
    box.hidden = app.guiding || !feltAxes(app.items, partDef);
    pickUp.hidden = !!app.turn;
    controls.hidden = !app.turn;
    if (app.turn === shownTurn) return;
    shownTurn = app.turn;
    const angles = toAngles(combine(combine(inverse(axes()), app.turn ?? FLAT), axes()));
    sliders.forEach(({ input }, i) => (input.value = String(Math.round(angles[i]!))));
    write();
  });
}
