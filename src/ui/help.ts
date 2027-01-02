import type { App } from './app';
import { $, closeButton, closeOnBackdrop, el, paragraph, row, spacer, titled } from './dom';

const KEYS: [key: string, does: string][] = [
  ['W', 'Draw a wire'],
  ['R', 'Turn a part'],
  ['X', 'X-ray'],
  ['N', 'Lamp only'],
  ['L', 'Labels'],
  ['C', 'Current dots'],
  ['P', 'Power on or off'],
  ['E', 'Open or close the code'],
  ['Space', 'Press the selected button'],
  ['M', 'Mute'],
  ['F', 'Zoom to the part'],
  ['0', 'Home view'],
  ['Del', 'Delete a part'],
  ['Ctrl D', 'Copy a part'],
  ['Ctrl Z', 'Undo'],
  ['Ctrl K', 'Find anything'],
];

/** The file only exists once the app is built. */
const licensesLink = () =>
  el('a', { href: '/licenses.txt', target: '_blank', textContent: 'Licenses' });

/** Returns a function that opens the help window. */
export function help(app: App, startGuide: () => void) {
  const dialog = $<HTMLDialogElement>('helpbox');
  closeOnBackdrop(dialog);

  function splitRailsField() {
    const check = el('input', { type: 'checkbox', checked: app.settings.splitRails });
    check.onchange = () => app.setSplitRails(check.checked);
    return el('label', { className: 'row' }, check, 'My rails are split in the middle');
  }

  return () => {
    dialog.replaceChildren(
      row(
        el('h2', { textContent: 'How the bench works' }),
        spacer(),
        closeButton(() => dialog.close()),
      ),
      paragraph(
        'Holes that are joined',
        'In the middle of the board, each column has two groups of 5 joined holes: a to e, and f to j. The groove keeps them apart. The long + and − rails run along the edges. Point at any hole and the light spreads through everything joined to it, across wires too.',
      ),
      titled(
        'Side rails',
        splitRailsField(),
        el('p', {
          className: 'quiet',
          textContent:
            'Look at the red and blue lines on your real board. If they have a gap halfway, tick this.',
        }),
      ),
      paragraph(
        'What the simulation does',
        'It works out every voltage and current from how your parts are really connected. LEDs light up by their current, and the yellow dots move faster when more flows. Nothing breaks here: the app warns you when a real part would. A part you add as “Something else” isn’t simulated.',
      ),
      paragraph(
        'Code',
        'The XIAO ESP32S3 runs code you write in C++, the Arduino way. Place it, plug in its USB cable and click “Code”. In the editor, F1 lists everything it can do, and the palette button changes its colors. For a start that already works, open “Blink with code” in My circuits.',
      ),
      el(
        'div',
        { className: 'keys' },
        ...KEYS.flatMap(([key, does]) => [
          el('kbd', { textContent: key }),
          el('span', { textContent: does }),
        ]),
      ),
      row(
        el('button', {
          className: 'primary',
          textContent: 'Build my first circuit',
          onclick: () => {
            dialog.close();
            startGuide();
          },
        }),
        ...(import.meta.env.PROD ? [licensesLink()] : []),
      ),
    );
    dialog.showModal();
  };
}
