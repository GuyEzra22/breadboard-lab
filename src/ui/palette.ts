// Ctrl+K: type a few letters to place a part, run a command or open a circuit.
import { $, closeOnBackdrop, el } from './dom';

export interface Command {
  name: string;
  kind: string;
  /** Extra words that should find it. */
  words?: string;
  run(): void;
}

const MAX_RESULTS = 40;

/** Returns a function that opens the search window. */
export function palette(getCommands: () => Command[]) {
  const box = $<HTMLDialogElement>('palette');
  const input = el('input', { placeholder: 'Type a part, a command or a circuit' });
  const list = el('ul');
  input.setAttribute('aria-label', 'Find anything');
  list.setAttribute('role', 'listbox');
  box.append(input, list);
  closeOnBackdrop(box);

  let commands: Command[] = [];
  let results: Command[] = [];
  let current = 0;

  function run(command: Command) {
    box.close();
    command.run();
  }

  function draw() {
    results = search(commands, input.value);
    current = 0;
    list.replaceChildren(...results.map(resultLine));
    if (!results.length)
      list.append(el('li', { textContent: 'Nothing matches. Try a shorter word.' }));
    markCurrent();
  }

  function resultLine(command: Command, index: number) {
    const line = el(
      'li',
      {
        onclick: () => run(command),
        onpointermove: () => {
          if (current === index) return;
          current = index;
          markCurrent();
        },
      },
      el('span', { textContent: command.name }),
      el('span', { textContent: command.kind }),
    );
    line.setAttribute('role', 'option');
    return line;
  }

  function markCurrent() {
    [...list.children].forEach((line, i) =>
      line.setAttribute('aria-selected', String(i === current && results.length > 0)),
    );
  }

  function step(by: number) {
    if (!results.length) return;
    current = (current + by + results.length) % results.length;
    markCurrent();
    list.children[current]!.scrollIntoView({ block: 'nearest' });
  }

  input.oninput = draw;
  input.onkeydown = event => {
    const chosen = results[current];
    if (event.key === 'ArrowDown') step(1);
    else if (event.key === 'ArrowUp') step(-1);
    else if (event.key === 'Enter' && chosen) run(chosen);
    else return;
    event.preventDefault();
  };

  return () => {
    commands = getCommands();
    input.value = '';
    box.showModal();
    draw();
  };
}

/** Commands that have every typed word. A match in the name comes before one in the other words. */
function search(commands: Command[], text: string): Command[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (value: string) => words.every(word => value.toLowerCase().includes(word));
  const byName = commands.filter(command => matches(command.name));
  const byOtherWords = commands.filter(
    ({ name, kind, words: extra = '' }) => !matches(name) && matches(`${name} ${kind} ${extra}`),
  );
  return [...byName, ...byOtherWords].slice(0, MAX_RESULTS);
}
