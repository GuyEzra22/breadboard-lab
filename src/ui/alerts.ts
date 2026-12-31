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
  let texts: HTMLElement[] = [];
  /** Dangers that already made their sound. One that comes back by itself stays quiet. */
  let heard = new Set<string>();

  function card(warning: Warning, index: number) {
    const isDanger = warning.level === 'danger';
    return el(
      'button',
      {
        className: isDanger ? 'alert hot' : 'alert',
        onclick: () => {
          const id = shown?.[index]?.items[0];
          if (id) app.select({ type: 'item', id });
        },
      },
      el('strong', { textContent: warning.title }),
      ...texts.slice(index, index + 1),
    );
  }

  app.onReadings(() => {
    const warnings = app.sim.ok ? app.sim.warnings : [UNSOLVED];
    const isSame = !!shown && idsOf(warnings) === idsOf(shown);
    const isFirst = !shown;
    shown = warnings;
    // Only the numbers in the texts can differ. A new card would lose a click that is under way.
    if (isSame) {
      texts.forEach((text, i) => {
        if (text.textContent !== warnings[i]!.text) text.textContent = warnings[i]!.text;
      });
      return;
    }

    const newDangers = warnings.filter(({ id, level }) => level === 'danger' && !heard.has(id));
    if (!isFirst && newDangers.length) app.sound.play('no');
    for (const { id } of newDangers) heard.add(id);

    texts = warnings.slice(0, MAX_WITH_TEXT).map(({ text }) => el('span', { textContent: text }));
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
  app.editor.onChange(() => {
    heard = new Set(shown?.map(({ id }) => id));
  });
}

const idsOf = (warnings: Warning[]) => JSON.stringify(warnings.map(({ id }) => id));
