// The two bars around the code: the buttons for the board at the top, and how things are at the bottom.
import type { Problem } from '../../code/problems';
import { countText, el, iconButton, row } from '../dom';
import { icon } from '../icons';
import type { Build } from './builder';
import { toolButton } from './sidebar';

interface Actions {
  build(kind: Build): void;
  reset(): void;
  toggleUsb(): void;
  toggleSide(): void;
  togglePanel(): void;
  toggleFull(): void;
  close(): void;
  showProblems(): void;
  goToLine(): void;
}
/** How the board and the window are right now. */
interface State {
  name: string;
  /** The color of the lamp, and what it means. */
  kind: string;
  text: string;
  isBuilding: boolean;
  isOn: boolean;
  isPlugged: boolean;
  hasSide: boolean;
  hasPanel: boolean;
  isFull: boolean;
}

export function boardBar(actions: Actions, themeButton: HTMLElement) {
  const verify = iconButton({
    icon: 'check',
    label: 'Verify',
    title: 'Check the whole sketch (Ctrl+R)',
    onclick: () => actions.build('verify'),
  });
  const upload = iconButton({
    icon: 'upload',
    label: 'Upload',
    title: 'Put it on the board and run it (Ctrl+U)',
    className: 'upload',
    onclick: () => actions.build('upload'),
  });
  const reset = iconButton({
    icon: 'turn',
    label: 'Reset',
    title: 'Start the code again',
    onclick: actions.reset,
  });
  const usb = iconButton({
    icon: 'usb',
    label: '',
    title: 'The cable between the computer and the board',
    onclick: actions.toggleUsb,
  });
  const board = el('div', { className: 'ide-board' });
  const side = toolButton('sidebar', 'Files and pins (Ctrl+B)', actions.toggleSide);
  const panel = toolButton('panel', 'Problems and output (Ctrl+J)', actions.togglePanel);
  const full = toolButton('full', '', actions.toggleFull);
  const close = toolButton('close', 'Close the code', actions.close);
  const top = el(
    'header',
    { className: 'ide-bar' },
    verify,
    upload,
    board,
    el('span', { className: 'grow' }),
    reset,
    usb,
    row(themeButton, side, panel, full, close),
  );

  const state = el('span', { className: 'state' });
  state.setAttribute('role', 'status');
  const problemCount = el('button', { onclick: actions.showProblems });
  const place = el('button', { title: 'Go to a line', onclick: actions.goToLine });
  const boardName = el('span');
  const bottom = el(
    'footer',
    { className: 'ide-status' },
    state,
    problemCount,
    el('span', { className: 'grow' }),
    place,
    el('span', { textContent: 'Spaces: 2' }),
    el('span', { textContent: 'C++' }),
    boardName,
  );

  return {
    top,
    bottom,
    showPlace(line: number, column: number) {
      place.textContent = `Ln ${line}, Col ${column}`;
    },
    showCounts(problems: Problem[]) {
      const count = (level: Problem['level']) =>
        problems.filter(problem => problem.level === level).length;
      const [errors, warnings] = [count('error'), count('warning')];
      problemCount.replaceChildren(
        icon('error'),
        String(errors),
        icon('warning'),
        String(warnings),
      );
      problemCount.classList.toggle('bad', errors > 0);
      problemCount.title = `${countText(errors, 'error')}, ${countText(warnings, 'warning')}`;
    },
    show({ name, kind, text, isBuilding, isOn, isPlugged, ...view }: State) {
      side.setAttribute('aria-pressed', String(view.hasSide));
      panel.setAttribute('aria-pressed', String(view.hasPanel));
      const fullLabel = view.isFull ? 'Back to the bench' : 'Full screen';
      full.title = fullLabel;
      full.setAttribute('aria-label', fullLabel);
      full.replaceChildren(icon(view.isFull ? 'split' : 'full'));

      const lamp = () => el('i', { className: `lamp ${kind}` });
      board.replaceChildren(
        lamp(),
        el('b', { textContent: name }),
        el('span', { textContent: text }),
      );
      state.replaceChildren(lamp(), text);
      verify.disabled = upload.disabled = isBuilding;
      reset.disabled = !isOn;
      usb.replaceChildren(icon('usb'), isPlugged ? 'Unplug USB' : 'Plug in USB');
      usb.classList.toggle('unplugged', !isPlugged);
      boardName.textContent = `${name} ${isPlugged ? 'on USB' : 'not connected'}`;
    },
  };
}
