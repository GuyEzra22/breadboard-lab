// Warnings in plain words. Clicking one selects the part it is about.
import type { Warning } from '../sim/model';
import type { App } from './app';
import { $, el } from './dom';

const MAX_SHOWN = 3;
/** Only the first ones show their full text. */
const MAX_WITH_TEXT = 2;

const UNSOLVED: Warning = {
  id: 'unsolved',
  level: 'watch',
  title: 'The app can’t work out this circuit',
  text: 'The simulation didn’t find a stable answer, so it shows no numbers. Undo the last change and try again.',
  items: [],
};

export function alerts(app: App) {
  const box = $('alerts');
  let shown: Warning[] | null = null;

  function card(warning: Warning, index: number) {
    const isDanger = warning.level === 'danger';
    return el(
      'button',
      {
        className: isDanger ? 'alert hot' : 'alert',
        onclick: () => {
          const [id] = warning.items;
          if (id) app.select({ type: 'item', id });
        },
      },
      el('strong', { textContent: warning.title }),
      ...(index < MAX_WITH_TEXT ? [el('span', { textContent: warning.text })] : []),
    );
  }

  app.onChange(() => {
    const warnings = app.sim.ok ? app.sim.warnings : [UNSOLVED];
    if (shown && textOf(warnings) === textOf(shown)) return;

    const isNewDanger = ({ id, level }: Warning) =>
      level === 'danger' && !shown?.some(old => old.id === id);
    if (shown && warnings.some(isNewDanger)) app.sound.play('no');
    shown = warnings;

    const cards = warnings.slice(0, MAX_SHOWN).map(card);
    const more = warnings.length - MAX_SHOWN;
    if (more > 0)
      cards.push(
        el('button', {
          className: 'alert more',
          textContent: `And ${more} more. Fix these first.`,
        }),
      );
    box.hidden = !warnings.length;
    box.replaceChildren(...cards);
  });
}

const textOf = (warnings: Warning[]) => JSON.stringify(warnings.map(({ id, text }) => [id, text]));
