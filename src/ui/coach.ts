// The step-by-step first build, shown right on the board.
import { emptyCircuit, type Circuit } from '../board/circuit';
import { FIRST_LIGHT, stepState, type Step } from '../board/guide';
import { locate } from '../board/locate';
import { findSocket } from '../board/placement';
import { partDef } from '../parts';
import type { App } from './app';
import { $, el, row, spacer } from './dom';
import type { Interaction } from './interaction';
import type { Tray } from './tray';

export function coach(app: App, act: Interaction, tray: Tray, open: (circuit: Circuit) => void) {
  const box = $('coach');
  /** Index of the step on screen. FIRST_LIGHT.length means everything is done. */
  let current = 0;
  let isBackwards = false;
  let isDrawn = false;
  let wasLit = false;

  function start() {
    if (app.items.length) open(emptyCircuit(app.library.freeName('My first light')));
    app.guiding = true;
    app.selection = null;
    current = 0;
    isDrawn = false;
    wasLit = false;
    app.changed();
    app.scene.view('home');
  }
  function stop() {
    app.guiding = false;
    box.hidden = true;
    tray.point(null);
    app.scene.setHologram(null);
    act.cancel();
  }

  function update() {
    if (!app.guiding) return;
    wasLit ||= isAnyLedLit(app);
    const states = FIRST_LIGHT.map(step =>
      stepState(step, app.items, app.settings.splitRails, wasLit),
    );
    const firstOpen = states.findIndex(state => state !== 'done');
    const next = firstOpen < 0 ? FIRST_LIGHT.length : firstOpen;
    const backwards = states[next] === 'backwards';
    if (isDrawn && next === current && backwards === isBackwards) return;

    const moved = isDrawn && next > current;
    if (moved) app.sound.play('done');
    current = next;
    isBackwards = backwards;
    isDrawn = true;
    box.hidden = false;
    const step = FIRST_LIGHT[current];
    if (step) {
      box.replaceChildren(...stepContent(step));
      prepare(step, moved);
    } else {
      box.replaceChildren(...finishContent());
      tray.point(null);
      app.scene.setHologram(null);
    }
  }

  /** Points at the part and shows where it goes. Picks up a wire if the step needs one. */
  function prepare(step: Step, moved: boolean) {
    const def = step.part ? partDef(step.part)! : null;
    const holes =
      step.action === 'plug' ? findSocket(app.items, partDef, def!).holes : (step.holes ?? null);
    const points = holes?.map(loc => locate(loc, app.items, partDef)!);
    tray.point(step.part ?? null);
    app.scene.setHologram(holes && def, points, step.color ? { color: step.color } : {});
    if (step.color) app.wireColor = step.color;

    // This runs while the app tells everyone about a change, so new changes wait until that's done.
    queueMicrotask(() => {
      if (step.color && !act.drawingWire) act.startWire();
      if (!step.color && act.drawingWire) act.cancel();
      if (moved && partDef(step.part ?? '')?.category === 'Power') app.scene.view('home');
    });
  }

  const progressDots = () =>
    FIRST_LIGHT.map((_, i) => {
      if (i === current) return el('i', { className: 'now' });
      return el('i', { className: i < current ? 'done' : '' });
    });

  function stepContent(step: Step): HTMLElement[] {
    const content = [
      el(
        'div',
        { className: 'top' },
        ...progressDots(),
        el('span', { textContent: `Step ${current + 1} of ${FIRST_LIGHT.length}` }),
        spacer(),
        el('button', { className: 'plain', textContent: 'Stop the guide', onclick: stop }),
      ),
      el('h2', { textContent: step.title }),
      el('p', { textContent: step.text }),
    ];
    if (isBackwards)
      content.push(
        el('p', {
          className: 'warn',
          textContent:
            step.part === 'led-red'
              ? 'The LED is backwards. Undo with Ctrl+Z, or click it and press R twice.'
              : 'That’s the wrong way round. Undo with Ctrl+Z and try again.',
        }),
      );
    return content;
  }

  function finishContent(): HTMLElement[] {
    const showMetal = () => {
      stop();
      app.setXray(true);
    };
    return [
      el('div', { className: 'top' }, ...progressDots()),
      el('h2', { textContent: 'You lit your first LED' }),
      el('p', {
        textContent:
          'The yellow dots are the electricity. It runs from the + rail, through the button, the resistor and the LED, and back to the − rail. Let go of the button and the path is broken, so the LED goes dark.',
      }),
      el('p', {
        className: 'quiet',
        textContent: 'Next, try swapping the resistor for 1K or 10K and see how the light changes.',
      }),
      row(
        el('button', {
          className: 'primary',
          textContent: 'See the metal inside',
          onclick: showMetal,
        }),
        el('button', { textContent: 'Finish', onclick: stop }),
      ),
    ];
  }

  app.onChange(update);
  return { start };
}
export type Coach = ReturnType<typeof coach>;

const isAnyLedLit = (app: App) =>
  app.items.some(
    item => partDef(item.part)?.sim?.model === 'led' && app.sim.readings.get(item.id)?.light,
  );
