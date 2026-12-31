// The button that picks the editor's color theme, and its little window.
import type { App } from '../app';
import { el } from '../dom';
import { toolButton } from './sidebar';
import { THEMES, themeOf, type Theme } from './themes';

/** A taste of the theme: its background, with the colors that stand out most in code. */
function sample({ colors }: Theme) {
  const box = el('i', { className: 'sample' });
  box.style.background = colors.background;
  for (const color of [colors.keyword, colors.function, colors.string, colors.number]) {
    const dot = el('i');
    dot.style.background = color;
    box.append(dot);
  }
  return box;
}

export function themeMenu(app: App) {
  const choices = THEMES.map(theme => ({
    id: theme.id,
    choice: el(
      'button',
      { onclick: () => app.changeSettings({ codeTheme: theme.id }) },
      sample(theme),
      theme.name,
    ),
  }));
  const menu = el(
    'div',
    { className: 'theme-menu', popover: 'auto' },
    ...choices.map(({ choice }) => choice),
  );
  const button = toolButton('palette', 'Color theme', () => undefined);
  button.popoverTargetElement = menu;
  menu.addEventListener('beforetoggle', () => {
    const { right, bottom } = button.getBoundingClientRect();
    menu.style.right = `${Math.max(8, innerWidth - right)}px`;
    menu.style.top = `${bottom + 8}px`;
  });

  return {
    button,
    menu,
    open() {
      menu.showPopover();
      choices.find(({ id }) => id === themeOf(app.settings.codeTheme).id)?.choice.focus();
    },
    show(current: Theme) {
      for (const { id, choice } of choices)
        choice.setAttribute('aria-pressed', String(id === current.id));
    },
  };
}
