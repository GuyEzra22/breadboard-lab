import '@fontsource/barlow/400.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-semi-condensed/400.css';
import '@fontsource/barlow-semi-condensed/500.css';
import '@fontsource/barlow-semi-condensed/600.css';
import '@fontsource/barlow-semi-condensed/700.css';
import './style.css';
import { Editor } from './board/history';
import { Library } from './board/library';
import { addToTray, partDef } from './parts';
import { alerts } from './ui/alerts';
import { App } from './ui/app';
import { boardTurner } from './ui/board-turner';
import { buzzers } from './ui/buzzers';
import { circuits as circuitActions } from './ui/circuits';
import { clock } from './ui/clock';
import { coach } from './ui/coach';
import { allCommands } from './ui/commands';
import { contextBar } from './ui/context-bar';
import { details } from './ui/details';
import { $, toast } from './ui/dom';
import { gallery } from './ui/gallery';
import { help } from './ui/help';
import { icon } from './ui/icons';
import './ui/ide/ide.css';
import { workbench } from './ui/ide/workbench';
import { Interaction } from './ui/interaction';
import { updateLayout } from './ui/layout';
import { musicMenu } from './ui/music-menu';
import { ownPartForm } from './ui/own-part-form';
import { palette } from './ui/palette';
import { shortcuts } from './ui/shortcuts';
import { Sound } from './ui/sound';
import { toolbar } from './ui/toolbar';
import { tray } from './ui/tray';
import { SceneView } from './view/scene';
import { Studio } from './view/studio';

for (const element of document.querySelectorAll<HTMLElement>('[data-icon]'))
  element.prepend(icon(element.dataset.icon!));

// The mat and the board are printed with this font, so it has to be ready first.
await Promise.all(
  [500, 600].map(weight => document.fonts.load(`${weight} 20px "Barlow Semi Condensed"`)),
).catch(() => undefined);

const library = new Library(localStorage, partDef);
library.ownParts.forEach(addToTray);
const lastTime = library.loadLast();
lastTime.ownParts.forEach(addToTray);
const { splitRails, night } = library.settings;
document.documentElement.toggleAttribute('data-night', night);

const sound = new Sound();
const scene = new SceneView($('stage'), splitRails, night);
const app = new App(new Editor(lastTime.circuit), library, scene, new Studio(), sound);

// Each of these listens to the app and keeps its own part of the screen up to date.
const act = new Interaction(app);
const bins = tray(app, act);
details(app, act);
const bar = contextBar(app, act);
alerts(app);
const circuits = circuitActions(app, act);
workbench(app, act, circuits.save);
boardTurner(app, act);
const guide = coach(app, act, bins, circuits.open);
const toggles = toolbar(app, act, circuits, guide);

const openGallery = gallery(app, act, circuits);
const openHelp = help(app, guide.start);
const openPartForm = ownPartForm(app);
const openPalette = palette(() =>
  allCommands({ app, act, circuits, guide, toggles, openGallery, openHelp, openPartForm }),
);
$('circuits').onclick = openGallery;
$('help').onclick = openHelp;
$('add-part').onclick = openPartForm;
$('find').onclick = openPalette;
shortcuts(app, act, toggles, openPalette);

function refreshScene() {
  const { settings, sim, pressed } = app;
  sound.on = settings.sound;
  document.documentElement.toggleAttribute('data-night', settings.night);
  scene.showLabels = settings.labels;
  scene.setNight(settings.night);
  scene.show(sim, pressed, settings.dots);
  scene.isCovered = settings.codeFullScreen && !!app.codeOf;
  updateLayout(scene, app.settings.codeWidth);
}
app.onReadings(refreshScene);
// After refreshScene, which passes on whether the app is muted.
buzzers(app);
clock(app);
musicMenu(app);
addEventListener('resize', () => updateLayout(scene, app.settings.codeWidth));
scene.onFrame = bar.follow;

playOpening();
// The first frame is drawn before the second one is asked for, so the board is there by then.
requestAnimationFrame(() => requestAnimationFrame(hideLoading));
if (lastTime.skipped.length)
  toast(`Some parts could not be loaded. ${lastTime.skipped.join(' ')}`, 10000);

function hideLoading() {
  const loading = $('loading');
  const fade = loading.animate([{ opacity: 0 }], 300);
  fade.onfinish = () => loading.remove();
}

/** The board builds itself, then the tray slides in. Any click or key skips it. */
function playOpening() {
  updateLayout(scene, app.settings.codeWidth);
  const seconds = scene.playOpening();
  app.showNets();
  app.changed();
  scene.fitOpening();

  const showPanels = () => document.body.classList.remove('opening');
  if (!seconds) {
    showPanels();
    return;
  }
  const timer = setTimeout(showPanels, seconds * 1000 - 350);
  const skip = () => {
    clearTimeout(timer);
    showPanels();
    scene.skipOpening();
  };
  addEventListener('pointerdown', skip, { once: true, capture: true });
  addEventListener('keydown', skip, { once: true, capture: true });
}

// Lets automated checks find holes on the screen. Not part of the app itself.
if (import.meta.env.DEV) Object.assign(window, { bbl: { app, scene, act } });
