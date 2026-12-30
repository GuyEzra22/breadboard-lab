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
    const key = JSON.stringify(list.map(warning => [warning.id, warning.text]));
    if (key === shown) return;
    const worse = list.some(
      warning => warning.level === 'danger' && !shown.includes(JSON.stringify(warning.id)),
    );
    if (worse && shown) app.sound.play('no');
    shown = key;
    box.hidden = !list.length;
    const cards = list.slice(0, 3).map((warning, i) =>
      el(
        'button',
        {
          className: `alert${warning.level === 'danger' ? ' hot' : ''}`,
          onclick: () => {
            const id = warning.items[0];
            if (id) app.select({ type: 'item', id });
          },
        },
        el('strong', { textContent: warning.title }),
        ...(i < 2 ? [el('span', { textContent: warning.text })] : []),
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
