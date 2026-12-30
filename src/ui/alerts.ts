// Warnings in plain words. Clicking one selects the part it is about.
import type { App } from './app';
import { $, el } from './dom';

export function alerts(app: App) {
  const box = $('alerts');
  let shown = '';
  app.onChange(() => {
    const list = app.sim.ok
      ? app.sim.warnings
      : [
          {
            id: 'unsolved',
            level: 'watch' as const,
            title: 'The app can’t work out this circuit',
            text: 'The simulation didn’t find a stable answer, so it shows no numbers. Undo the last change and try again.',
            items: [],
          },
        ];
    const key = JSON.stringify(list.map(w => [w.id, w.text]));
    if (key === shown) return;
    const worse = list.some(w => w.level === 'danger' && !shown.includes(JSON.stringify(w.id)));
    if (worse && shown) app.sound.play('no');
    shown = key;
    box.hidden = !list.length;
    const cards = list.slice(0, 3).map((w, i) =>
      el(
        'button',
        {
          className: `alert${w.level === 'danger' ? ' hot' : ''}`,
          onclick: () => {
            const id = w.items[0];
            if (id) app.select({ type: 'item', id });
          },
        },
        el('strong', { textContent: w.title }),
        ...(i < 2 ? [el('span', { textContent: w.text })] : []),
      ),
    );
    if (list.length > 3)
      cards.push(
        el('button', {
          className: 'alert more',
          textContent: `And ${list.length - 3} more. Fix these first.`,
        }),
      );
    box.replaceChildren(...cards);
  });
}
