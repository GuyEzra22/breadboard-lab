// The buttons around the 3D view.
import { EXAMPLES } from '../board/examples';
import { partDef, PARTS } from '../parts';
import type { ViewName } from '../view/shots';
import type { App } from './app';
import type { Circuits } from './circuits';
import type { Coach } from './coach';
import { $, el, swatches, toast } from './dom';
import type { Interaction } from './interaction';

/** Things you can switch on and off, by button, key or the search window. */
export type Toggles = Record<
  'wire' | 'xray' | 'dots' | 'labels' | 'night' | 'sound' | 'power' | 'open-code',
  () => void
>;

export function toolbar(app: App, act: Interaction, circuits: Circuits, guide: Coach): Toggles {
  const powerModule = () =>
    app.items.find(item => partDef(item.part)?.sim?.model === 'power-module');

  const flip = (setting: 'dots' | 'labels' | 'night') => () => {
    app.sound.play('tap');
    app.changeSettings({ [setting]: !app.settings[setting] });
  };
  const toggles: Toggles = {
    wire: () => act.toggleWire(),
    xray: () => {
      app.sound.play('tap');
      app.setXray(!app.xray);
    },
    dots: flip('dots'),
    labels: flip('labels'),
    night: flip('night'),
    sound: () => {
      app.changeSettings({ sound: !app.settings.sound });
      app.sound.play('tap');
    },
    power: () => {
      const module = powerModule();
      if (module) app.setProp(module.id, 'on', !module.props.on);
    },
    'open-code': () => {
      app.sound.play('tap');
      const board = app.items.find(item => partDef(item.part)?.controller);
      if (board) {
        app.showCode(app.codeOf ? null : board.id);
        return;
      }
      const { id, name } = PARTS.find(({ controller }) => controller)!;
      app.select({ type: 'part', id });
      toast(`Code needs a board to run on. Place the ${name} first, then click Code again.`, 7000);
    },
  };

  for (const [id, toggle] of Object.entries(toggles)) $(id).onclick = toggle;
  $('undo').onclick = () => act.undo();
  $('redo').onclick = () => act.redo();
  $('clear').onclick = () => act.clearBoard();
  $('start-guide').onclick = guide.start;
  $('open-example').onclick = () => circuits.openExample(EXAMPLES[0]!);
  for (const button of document.querySelectorAll<HTMLElement>('[data-v]'))
    button.onclick = () => app.scene.view(button.dataset.v as ViewName);

  const setPressed = (id: string, on: boolean) => $(id).setAttribute('aria-pressed', String(on));

  function showPower() {
    const module = powerModule();
    $('power').hidden = !module;
    if (!module) return;
    const hasSource = app.sim.readings.get(module.id)?.volts != null;
    let text = 'Power is off';
    if (module.props.on) text = hasSource ? 'Power is on' : 'No battery';
    setPressed('power', !!module.props.on && hasSource);
    $('power').replaceChildren(el('i', { className: 'lamp' }), text);
  }
  function showWireColors() {
    const pick = (color: string) => {
      app.wireColor = color;
      showWireColors();
    };
    $('colors').hidden = !act.drawingWire;
    $('colors').replaceChildren(...swatches(app.wireColor, pick));
  }

  app.onChange(() => {
    const { dots, labels, night, sound } = app.settings;
    setPressed('wire', act.drawingWire);
    setPressed('xray', app.xray);
    setPressed('dots', dots);
    setPressed('labels', labels);
    setPressed('night', night);
    setPressed('sound', !sound);
    setPressed('open-code', !!app.codeOf);
    $<HTMLButtonElement>('undo').disabled = !app.editor.canUndo;
    $<HTMLButtonElement>('redo').disabled = !app.editor.canRedo;
    $<HTMLButtonElement>('clear').disabled = !app.items.length;
    $('invite').hidden = app.items.length > 0 || app.guiding || act.busy || !!app.selection;
    showPower();
    showWireColors();
  });
  return toggles;
}
