// Ctrl+K: type a few letters to place a part, run a command or open a circuit.
import { $, el } from './dom';

export interface Command {
  name: string;
  kind: string;
  words?: string;
  run(): void;
}

export function palette(commands: () => Command[]) {
  const box = $<HTMLDialogElement>('palette');
  const input = el('input', { placeholder: 'Type a part, a command or a circuit' });
  const element = el('ul');
  input.setAttribute('aria-label', 'Find anything');
  element.setAttribute('role', 'listbox');
  box.append(input, element);
  let all: Command[] = [];
  let shown: Command[] = [];
  let at = 0;

  function draw() {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    shown = all
      .map(command => ({
        c: command,
        n: command.name.toLowerCase(),
        t: `${command.name} ${command.kind} ${command.words ?? ''}`.toLowerCase(),
      }))
      .filter(x => words.every(w => x.t.includes(w)))
      .sort(
        (a, b) =>
          Number(words.every(w => b.n.includes(w))) - Number(words.every(w => a.n.includes(w))),
      )
      .map(x => x.c)
      .slice(0, 40);
    at = Math.min(at, Math.max(0, shown.length - 1));
    element.replaceChildren(
      ...shown.map((command, i) => {
        const li = el(
          'li',
          {
            onclick: () => run(command),
            onpointermove: () => {
              if (at !== i) {
                at = i;
                mark();
              }
            },
          },
          el('span', { textContent: command.name }),
          el('span', { textContent: command.kind }),
        );
        li.setAttribute('role', 'option');
        return li;
      }),
    );
    if (!shown.length)
      element.append(el('li', { textContent: 'Nothing matches. Try a shorter word.' }));
    mark();
  }
  function mark() {
    [...element.children].forEach((li, i) =>
      li.setAttribute('aria-selected', String(i === at && !!shown.length)),
    );
  }
  function run(command: Command) {
    box.close();
    command.run();
  }
  input.oninput = () => {
    at = 0;
    draw();
  };
  input.onkeydown = event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!shown.length) return;
      at = (at + (event.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
      mark();
      element.children[at]!.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && shown[at]) {
      event.preventDefault();
      run(shown[at]!);
    }
  };
  box.onclick = event => {
    if (event.target === box) box.close();
  };
  return () => {
    all = commands();
    input.value = '';
    at = 0;
    box.showModal();
    draw();
  };
}
