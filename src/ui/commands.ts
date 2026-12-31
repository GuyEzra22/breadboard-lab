// Everything the search window (Ctrl+K) can find.
import { EXAMPLES } from '../board/examples';
import { PARTS } from '../parts';
import type { App } from './app';
import type { Circuits } from './circuits';
import type { Coach } from './coach';
import type { Interaction } from './interaction';
import { MOODS, pickMusic } from './music-menu';
import type { Command } from './palette';
import type { Toggles } from './toolbar';

interface Sources {
  app: App;
  act: Interaction;
  circuits: Circuits;
  guide: Coach;
  toggles: Toggles;
  openGallery(): void;
  openHelp(): void;
  openPartForm(): void;
}

export function allCommands(sources: Sources): Command[] {
  const { app, act, circuits, guide, toggles, openGallery, openHelp, openPartForm } = sources;

  const parts = PARTS.filter(def => !def.comingIn).map(def => ({
    name: def.name,
    kind: def.legs === 'wire' ? 'Draw it' : `Place it, ${Math.max(0, app.countLeft(def))} left`,
    words: `${def.category} ${def.keywords ?? ''}`,
    run: () => act.carry(def, false),
  }));

  const command = (name: string, run: () => void): Command => ({ name, kind: 'Command', run });
  const commands = [
    command('Build my first circuit', guide.start),
    command('X-ray', toggles.xray),
    command('Lamp only', toggles.night),
    command('Labels', toggles.labels),
    command('Current dots', toggles.dots),
    command('Power on or off', toggles.power),
    command('Code', toggles['open-code']),
    command('Sound', toggles.sound),
    ...MOODS.map(([mood, name]) =>
      command(mood === 'off' ? name : `Music: ${name}`, () => pickMusic(app, mood)),
    ),
    command('Add your own part', openPartForm),
    command('Clear the board', () => act.clearBoard()),
    command('New circuit', circuits.startNew),
    command('My circuits', openGallery),
    command('Export this circuit', circuits.exportFile),
    command('Save a picture', circuits.savePicture),
    command('Help', openHelp),
    command('Home view', () => app.scene.view('home')),
    command('Top view', () => app.scene.view('top')),
    command('Front view', () => app.scene.view('front')),
    command('Side view', () => app.scene.view('side')),
  ];

  const examples = EXAMPLES.map(example => ({
    name: example.name,
    kind: 'Example',
    run: () => circuits.openExample(example),
  }));

  const saved = app.library
    .list()
    .filter(({ id }) => id !== app.editor.circuit.id)
    .map(({ id, name }) => ({ name, kind: 'Open circuit', run: () => circuits.openSaved(id) }));

  return [...parts, ...commands, ...examples, ...saved];
}
