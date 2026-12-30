// The step-by-step first build, shown right on the board.
import { emptyCircuit } from '../board/circuit';
import { findSocket } from '../board/placement';
import { FIRST_LIGHT, stepState } from '../board/guide';
import { locate } from '../board/locate';
import { partDef } from '../parts';
import type { App } from './app';
import { $, el } from './dom';
import type { Interaction } from './interaction';

export function coach(
  app: App,
  act: Interaction,
  tray: { point(id: string | null): void },
  newCircuit: (circuit: ReturnType<typeof emptyCircuit>) => void,
) {
  const box = $('coach');
  let step = -1;
  let drawn = '';
  let lit = false;

  function stop() {
    step = -1;
    drawn = '';
    app.guiding = false;
    box.hidden = true;
    tray.point(null);
    app.scene.setHologram(null);
    act.cancel();
  }
  function start() {
    const circuit = app.editor.circuit;
    if (circuit.items.length) newCircuit(emptyCircuit(app.library.freeName('My first light')));
    app.guiding = true;
    app.selection = null;
    step = 0;
    drawn = '';
    lit = false;
    app.changed();
    app.scene.view('home');
  }

  function update() {
    if (step < 0) return;
    const items = app.editor.circuit.items;
    const split = app.settings.splitRails;
    lit ||= [...app.sim.readings.entries()].some(
      ([id, r]) => r.light && app.editor.item(id)?.part.startsWith('led'),
    );
    const now = FIRST_LIGHT.findIndex(
      guideStep => stepState(guideStep, items, split, lit) !== 'done',
    );
    const state = now < 0 ? 'todo' : stepState(FIRST_LIGHT[now]!, items, split, lit);
    const k = `${now} ${state}`;
    if (k === drawn) return;
    const before = step;
    const first = !drawn;
    drawn = k;
    step = now < 0 ? FIRST_LIGHT.length : now;
    if (!first && step > before) app.sound.play('done');
    const dots = FIRST_LIGHT.map((_, i) =>
      el('i', { className: i < step ? 'done' : i === step ? 'now' : '' }),
    );
    box.hidden = false;

    if (now < 0) {
      tray.point(null);
      app.scene.setHologram(null);
      box.replaceChildren(
        el('div', { className: 'top' }, ...dots),
        el('h2', { textContent: 'You lit your first LED' }),
        el('p', {
          textContent:
            'The yellow dots are the electricity. It runs from the + rail, through the button, the resistor and the LED, and back to the − rail. Let go of the button and the path is broken, so the LED goes dark.',
        }),
        el('p', {
          className: 'quiet',
          textContent:
            'Next, try swapping the resistor for 1K or 10K and see how the light changes.',
        }),
        el(
          'div',
          { className: 'row' },
          el('button', {
            className: 'primary',
            textContent: 'See the metal inside',
            onclick: () => {
              stop();
              app.setXray(true);
            },
          }),
          el('button', { textContent: 'Finish', onclick: stop }),
        ),
      );
      return;
    }
    const s = FIRST_LIGHT[now]!;
    const def = s.part ? partDef(s.part)! : null;
    tray.point(s.part ?? null);
    const holes = s.action === 'plug' ? findSocket(items, partDef, def!).holes : s.holes;
    app.scene.setHologram(
      holes ? def : null,
      holes?.map(h => locate(h, items, partDef)!),
      s.color ? { color: s.color } : {},
    );
    if (!s.color && act.drawingWire) queueMicrotask(() => act.cancel());
    if (step > before && (s.part === 'power-module' || s.action === 'plug'))
      queueMicrotask(() => app.scene.view('home'));
    if (s.color) {
      app.wireColor = s.color;
      if (!act.drawingWire) queueMicrotask(() => act.startWire());
    }
    const stopKey = el('button', {
      className: 'plain',
      textContent: 'Stop the guide',
      onclick: stop,
    });
    box.replaceChildren(
      el(
        'div',
        { className: 'top' },
        ...dots,
        el('span', { textContent: `Step ${now + 1} of ${FIRST_LIGHT.length}` }),
        el('span', { className: 'grow' }),
        stopKey,
      ),
      el('h2', { textContent: s.title }),
      el('p', { textContent: s.text }),
    );
    if (state === 'backwards')
      box.append(
        el('p', {
          className: 'warn',
          textContent:
            s.part === 'led-red'
              ? 'The LED is backwards. Undo with Ctrl+Z, or click it and press R twice.'
              : 'That’s the wrong way round. Undo with Ctrl+Z and try again.',
        }),
      );
  }
  app.onChange(update);
  return { start, stop };
}
