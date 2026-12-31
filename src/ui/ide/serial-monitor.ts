// The Serial Monitor: what the board prints, and a line to send something back.
import type { SerialLog } from '../../code/serial-log';
import { el } from '../dom';

/** A program can print without a pause. Drawing the text again this often, in milliseconds, is enough. */
const DRAW_EVERY_MS = 80;

export function serialMonitor(send: (line: string) => void) {
  const output = el('pre', { tabIndex: 0 });
  output.setAttribute('role', 'log');
  output.setAttribute('aria-label', 'Text from the board');
  const empty = el('p', {
    textContent: 'What your code prints with Serial.println() shows up here.',
  });
  const input = el('input', { type: 'text', spellcheck: false, autocomplete: 'off' });
  input.setAttribute('aria-label', 'Text for the board');
  const button = el('button', { type: 'submit', textContent: 'Send' });
  const form = el('form', {}, input, button);
  form.onsubmit = event => {
    event.preventDefault();
    send(input.value);
    input.value = '';
  };
  const box = el('div', { className: 'serial', hidden: true }, empty, output, form);

  let log: SerialLog | null = null;
  let drawn = -1;
  let timer = 0;

  function draw() {
    timer = 0;
    if (!log || box.hidden || log.version === drawn) return;
    drawn = log.version;
    // Someone who scrolled up is reading, so the text stays where it is.
    const isAtEnd = output.scrollHeight - output.scrollTop - output.clientHeight < 30;
    output.textContent = log.text;
    empty.hidden = !log.isEmpty;
    if (isAtEnd) output.scrollTop = output.scrollHeight;
  }

  return {
    box,
    /** Shows this board's text. Call it whenever there may be more. */
    show(current: SerialLog, isOn: boolean) {
      if (current !== log) {
        log = current;
        drawn = -1;
      }
      input.disabled = button.disabled = !isOn;
      input.placeholder = isOn ? 'Type here and press Enter' : 'No code is running';
      if (!timer && log.version !== drawn) timer = window.setTimeout(draw, DRAW_EVERY_MS);
    },
    open() {
      box.hidden = false;
      drawn = -1;
      draw();
      output.scrollTop = output.scrollHeight;
    },
    close() {
      box.hidden = true;
    },
    clear() {
      log?.clear();
      draw();
    },
  };
}
