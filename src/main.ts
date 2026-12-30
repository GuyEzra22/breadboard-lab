import '@fontsource/barlow/400.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-semi-condensed/400.css';
import '@fontsource/barlow-semi-condensed/500.css';
import '@fontsource/barlow-semi-condensed/600.css';
import '@fontsource/barlow-semi-condensed/700.css';
import './style.css';
import { Editor } from './board/history';
import { Library } from './board/library';
import { EXAMPLES } from './board/examples';
import { partDef, PARTS } from './parts';
import { alerts } from './ui/alerts';
import { App } from './ui/app';
import { circuitsUi } from './ui/circuits';
import { coach } from './ui/coach';
import { details } from './ui/details';
import { $, closeKey, el, swatches, toast } from './ui/dom';
import { icon } from './ui/icons';
import { Interaction } from './ui/interaction';
import { palette, type Command } from './ui/palette';
import { Sound } from './ui/sound';
import { tray } from './ui/tray';
import { SceneView, type ViewName } from './view/scene';
import { Studio } from './view/studio';

for (const element of document.querySelectorAll<HTMLElement>('[data-icon]'))
  element.prepend(icon(element.dataset.icon!));

// The mat and the board are printed with this font, so it has to be ready first.
await Promise.all(
  [500, 600].map(w => document.fonts.load(`${w} 20px "Barlow Semi Condensed"`)),
).catch(() => undefined);

const library = new Library(localStorage, partDef);
const last = library.loadLast();
const sound = new Sound();
const night = () => document.documentElement.toggleAttribute('data-night', library.settings.night);
night();
const scene = new SceneView($('stage'), library.settings.splitRails, library.settings.night);
const app = new App(new Editor(last.circuit), library, scene, new Studio(), sound);
const act = new Interaction(app);
const bins = tray(app, act);
const panel = details(app, act);
alerts(app);
const circuits = circuitsUi(app, act);
const guide = coach(app, act, bins, circuit => circuits.open(circuit));
scene.onFrame = panel.follow;

const powerModule = () =>
  app.editor.circuit.items.find(i => partDef(i.part)?.sim?.model === 'power-module');
const toggles: Record<string, () => void> = {
  wire: () => act.toggleWire(),
  xray: () => {
    sound.play('tap');
    app.setXray(!app.xray);
  },
  dots: () => {
    sound.play('tap');
    app.set({ dots: !app.settings.dots });
  },
  power: () => {
    const item = powerModule();
    if (item) app.setProp(item.id, 'on', !item.props.on);
  },
  labels: () => {
    sound.play('tap');
    app.set({ labels: !app.settings.labels });
  },
  night: () => {
    sound.play('tap');
    app.set({ night: !app.settings.night });
  },
  sound: () => {
    app.set({ sound: !app.settings.sound });
    sound.play('tap');
  },
};
for (const [id, f] of Object.entries(toggles)) $(id).onclick = f;
$('undo').onclick = () => act.undo();
$('redo').onclick = () => act.redo();
$('start-guide').onclick = () => guide.start();
$('open-example').onclick = () => circuits.openExample(EXAMPLES[0]!);
document.querySelectorAll<HTMLElement>('[data-v]').forEach(element => {
  element.onclick = () => scene.view(element.dataset.v as ViewName);
});

function refresh() {
  const settings = app.settings;
  const item = powerModule();
  const fed = !!item && app.sim.readings.get(item.id)?.volts != null;
  scene.show(app.sim, app.pressed, settings.dots);
  $('power').hidden = !item;
  $('power').setAttribute('aria-pressed', String(!!item?.props.on && fed));
  $('power').replaceChildren(
    el('i', { className: 'lamp' }),
    !item ? '' : !item.props.on ? 'Power is off' : fed ? 'Power is on' : 'No battery',
  );
  sound.on = settings.sound;
  scene.showLabels = settings.labels;
  night();
  scene.setNight(settings.night);
  $<HTMLButtonElement>('undo').disabled = !app.editor.canUndo;
  $<HTMLButtonElement>('redo').disabled = !app.editor.canRedo;
  for (const [id, on] of Object.entries({
    wire: act.drawingWire,
    xray: app.xray,
    dots: settings.dots,
    labels: settings.labels,
    night: settings.night,
    sound: !settings.sound,
  }))
    $(id).setAttribute('aria-pressed', String(on));
  $('colors').hidden = !act.drawingWire;
  $('colors').replaceChildren(
    ...swatches(app.wireColor, c => {
      app.wireColor = c;
      refresh();
    }),
  );
  $('invite').hidden =
    app.editor.circuit.items.length > 0 || app.guiding || act.busy || !!app.selection;
  insets();
}
function insets() {
  const small = innerWidth <= 820;
  const coachBox = $('coach');
  const invite = $('invite');
  // On a narrow window the guide needs the space, so warnings go below it.
  $('alerts').style.top =
    !coachBox.hidden && innerWidth < 1420
      ? `${coachBox.offsetTop + coachBox.offsetHeight + 10}px`
      : '';
  scene.setInsets({
    top: !coachBox.hidden
      ? coachBox.offsetHeight + 78
      : !invite.hidden
        ? invite.offsetTop + invite.offsetHeight - 6
        : 64,
    bottom: $('tray').offsetHeight,
    left: small ? 50 : 120,
    right: $('info').hidden || small ? 0 : 342,
  });
}
app.onChange(refresh);
addEventListener('resize', insets);

function help() {
  const box = $<HTMLDialogElement>('helpbox');
  const check = el('input', { type: 'checkbox', checked: app.settings.splitRails });
  check.onchange = () => app.setSplit(check.checked);
  const text = (t: string, p: string) =>
    el('div', {}, el('h3', { textContent: t }), el('p', { textContent: p }));
  const keys = (
    [
      ['W', 'Draw a wire'],
      ['R', 'Turn a part'],
      ['X', 'X-ray'],
      ['N', 'Lamp only'],
      ['L', 'Labels'],
      ['C', 'Current dots'],
      ['P', 'Power on or off'],
      ['Space', 'Press the selected button'],
      ['M', 'Mute'],
      ['F', 'Zoom to the part'],
      ['0', 'Home view'],
      ['Del', 'Delete a part'],
      ['Ctrl D', 'Copy a part'],
      ['Ctrl Z', 'Undo'],
      ['Ctrl K', 'Find anything'],
    ] as const
  ).flatMap(([k, t]) => [el('kbd', { textContent: k }), el('span', { textContent: t })]);
  box.replaceChildren(
    el(
      'div',
      { className: 'row' },
      el('h2', { textContent: 'How the bench works' }),
      el('span', { className: 'grow' }),
      closeKey(() => box.close()),
    ),
    text(
      'Holes that are joined',
      'In the middle of the board, each column has two groups of 5 joined holes: a to e, and f to j. The groove keeps them apart. The long + and − rails run along the edges. Point at any hole and the light spreads through everything joined to it, across wires too.',
    ),
    el(
      'div',
      {},
      el('h3', { textContent: 'Side rails' }),
      el('label', { className: 'row' }, check, 'My rails are split in the middle'),
      el('p', {
        className: 'quiet',
        textContent:
          'Look at the red and blue lines on your real board. If they have a gap halfway, tick this.',
      }),
    ),
    text(
      'What the simulation does',
      'It works out every voltage and current from how your parts are really connected. LEDs light up by their current, and the yellow dots move faster when more flows. Nothing breaks here: the app warns you when a real part would. Parts marked “coming” aren’t simulated yet.',
    ),
    el('div', { className: 'keys' }, ...keys),
    el(
      'div',
      { className: 'row' },
      el('button', {
        className: 'primary',
        textContent: 'Build my first circuit',
        onclick: () => {
          box.close();
          guide.start();
        },
      }),
    ),
  );
  box.onclick = event => {
    if (event.target === box) box.close();
  };
  box.showModal();
}
$('help').onclick = help;

const find = palette((): Command[] => [
  ...PARTS.filter(def => !def.comingIn).map(p => ({
    name: p.name,
    kind: p.legs === 'wire' ? 'Draw it' : `Place it, ${Math.max(0, app.left(p))} left`,
    words: `${p.category} ${p.keywords ?? ''}`,
    run: () => act.carry(p, false),
  })),
  ...(
    [
      ['Build my first circuit', guide.start],
      ['X-ray', toggles.xray],
      ['Lamp only', toggles.night],
      ['Labels', toggles.labels],
      ['Current dots', toggles.dots],
      ['Power on or off', toggles.power],
      ['Sound', toggles.sound],
      ['New circuit', circuits.startNew],
      ['My circuits', circuits.show],
      ['Export this circuit', circuits.exportNow],
      ['Save a picture', circuits.savePicture],
      ['Help', help],
      ['Home view', () => scene.view('home')],
      ['Top view', () => scene.view('top')],
      ['Front view', () => scene.view('front')],
      ['Side view', () => scene.view('side')],
    ] as [string, () => void][]
  ).map(([name, run]) => ({ name, kind: 'Command', run })),
  ...EXAMPLES.map(x => ({ name: x.name, kind: 'Example', run: () => circuits.openExample(x) })),
  ...library
    .list()
    .filter(entry => entry.id !== app.editor.circuit.id)
    .map(entry => ({
      name: entry.name,
      kind: 'Open circuit',
      run: () => {
        const r = library.load(entry.id);
        if (r) circuits.open(r.circuit, r.skipped);
      },
    })),
]);
$('find').onclick = find;

addEventListener('keydown', event => {
  const k = event.key.toLowerCase();
  const ctrl = event.ctrlKey || event.metaKey;
  if (document.querySelector('dialog[open]')) return;
  if (ctrl && k === 'k') {
    event.preventDefault();
    find();
    return;
  }
  if (/INPUT|SELECT|TEXTAREA/.test((event.target as HTMLElement).tagName)) return;
  if (ctrl) {
    const run = {
      z: () => (event.shiftKey ? act.redo() : act.undo()),
      y: () => act.redo(),
      d: () => act.copySelected(),
    }[k];
    if (run) {
      event.preventDefault();
      run();
    }
    return;
  }
  if (event.altKey) return;
  (
    ({
      escape: () => act.escape(),
      delete: () => act.removeSelected(),
      backspace: () => act.removeSelected(),
      r: () => act.rotate(),
      w: toggles.wire,
      x: toggles.xray,
      n: toggles.night,
      l: toggles.labels,
      m: toggles.sound,
      c: toggles.dots,
      p: toggles.power,
      ' ': () => {
        const i = app.selectedItem;
        if (i && partDef(i.part)?.sim?.model === 'button') {
          event.preventDefault();
          app.press(i.id);
        }
      },
      '/': () => {
        event.preventDefault();
        find();
      },
      1: () => scene.view('front'),
      3: () => scene.view('side'),
      7: () => scene.view('top'),
      0: () => scene.view('home'),
      f: () => scene.view('fit'),
    }) as Record<string, (() => void) | undefined>
  )[k]?.();
});

addEventListener('keyup', event => {
  if (event.key === ' ') app.press(null);
});
addEventListener('blur', () => app.press(null));

// The opening: the board builds itself, then the tray slides in. Any click or key skips it.
refresh();
const seconds = scene.playOpening();
app.showNets();
app.changed();
scene.fitOpening();
const arrive = () => {
  document.body.classList.remove('opening');
};
if (!seconds) arrive();
else {
  const timer = setTimeout(arrive, seconds * 1000 - 350);
  const skip = () => {
    clearTimeout(timer);
    arrive();
    scene.skipOpening();
  };
  addEventListener('pointerdown', skip, { once: true, capture: true });
  addEventListener('keydown', skip, { once: true, capture: true });
}
if (last.skipped.length) toast(`Some parts could not be loaded. ${last.skipped.join(' ')}`, 10000);

// Lets automated checks find holes on the screen. Not part of the app itself.
if (import.meta.env.DEV) Object.assign(window, { bbl: { app, scene, act } });
