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
  const ul = el('ul');
  input.setAttribute('aria-label', 'Find anything');
  ul.setAttribute('role', 'listbox');
  box.append(input, ul);
  let all: Command[] = [];
  let shown: Command[] = [];
  let at = 0;

  function draw() {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    shown = all
      .map(c => ({
        c,
        n: c.name.toLowerCase(),
        t: `${c.name} ${c.kind} ${c.words ?? ''}`.toLowerCase(),
      }))
      .filter(x => words.every(w => x.t.includes(w)))
      .sort(
        (a, b) =>
          Number(words.every(w => b.n.includes(w))) - Number(words.every(w => a.n.includes(w))),
      )
      .map(x => x.c)
      .slice(0, 40);
    at = Math.min(at, Math.max(0, shown.length - 1));
    ul.replaceChildren(
      ...shown.map((c, i) => {
        const li = el(
          'li',
          {
            onclick: () => run(c),
            onpointermove: () => {
              if (at !== i) {
                at = i;
                mark();
              }
            },
          },
          el('span', { textContent: c.name }),
          el('span', { textContent: c.kind }),
        );
        li.setAttribute('role', 'option');
        return li;
      }),
    );
    if (!shown.length) ul.append(el('li', { textContent: 'Nothing matches. Try a shorter word.' }));
    mark();
  }
  function mark() {
    [...ul.children].forEach((li, i) =>
      li.setAttribute('aria-selected', String(i === at && !!shown.length)),
    );
  }
  function run(c: Command) {
    box.close();
    c.run();
  }
  input.oninput = () => {
    at = 0;
    draw();
  };
  input.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!shown.length) return;
      at = (at + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
      mark();
      ul.children[at]!.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && shown[at]) {
      e.preventDefault();
      run(shown[at]!);
    }
  };
  box.onclick = e => {
    if (e.target === box) box.close();
  };
  return () => {
    all = commands();
    input.value = '';
    at = 0;
    box.showModal();
    draw();
  };
}
