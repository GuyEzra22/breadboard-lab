// Keyboard shortcuts. The help window lists them too, so keep both in step.
import { partDef } from '../parts';
import type { App } from './app';
import { $ } from './dom';
import type { Interaction } from './interaction';
import type { Toggles } from './toolbar';

export function shortcuts(app: App, act: Interaction, toggles: Toggles, openPalette: () => void) {
  const { scene } = app;
  const withCtrl: Record<string, (event: KeyboardEvent) => void> = {
    z: event => (event.shiftKey ? act.redo() : act.undo()),
    y: () => act.redo(),
    d: () => act.copySelected(),
  };
  const plain: Record<string, (event: KeyboardEvent) => void> = {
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
    e: toggles['open-code'],
    f: () => scene.view('fit'),
    // The same view keys as on the number pad in Blender.
    0: () => scene.view('home'),
    1: () => scene.view('front'),
    3: () => scene.view('side'),
    7: () => scene.view('top'),
    ' ': event => {
      const item = app.selectedItem;
      if (!item || partDef(item.part)?.sim?.model !== 'button') return;
      event.preventDefault();
      app.press(item.id);
    },
    '/': event => {
      event.preventDefault();
      openPalette();
    },
  };

  addEventListener('keydown', event => {
    if (document.querySelector('dialog[open]')) return;
    const key = event.key.toLowerCase();
    const isCtrl = event.ctrlKey || event.metaKey;
    // The code editor has its own keys. In full screen, the bench behind it can't be seen.
    const isCoding = document.body.classList.contains('code-full');
    if (isCoding || $('code').contains(event.target as Node)) return;
    if (isCtrl && key === 'k') {
      event.preventDefault();
      openPalette();
      return;
    }
    if (/INPUT|SELECT|TEXTAREA/.test((event.target as HTMLElement).tagName)) return;
    if (isCtrl) {
      if (!withCtrl[key]) return;
      event.preventDefault();
      withCtrl[key](event);
    } else if (!event.altKey) plain[key]?.(event);
  });
  addEventListener('keyup', event => {
    if (event.key === ' ') app.press(null);
  });
  addEventListener('blur', () => app.press(null));
}
