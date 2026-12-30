// Name, autosave, and the "My circuits" window.
import { emptyCircuit, type Circuit } from '../board/circuit';
import { EXAMPLES, type Example } from '../board/examples';
import { fromJson, toJson } from '../board/file';
import { partDef } from '../parts';
import type { App } from './app';
import { $, closeKey, el, toast } from './dom';
import type { Interaction } from './interaction';

export function circuitsUi(app: App, act: Interaction) {
  const { editor, library } = app;
  const dialog = $<HTMLDialogElement>('dialog');
  const name = $<HTMLInputElement>('name');
  const file = $<HTMLInputElement>('file');

  function save(): boolean {
    try {
      library.save(editor.circuit);
      $('saved').textContent = 'Saved';
      return true;
    } catch {
      $('saved').textContent = 'Not saved';
      toast('The browser’s storage is full or blocked. Export this circuit to keep it.', 9000);
      return false;
    }
  }
  const showName = () => {
    name.value = editor.circuit.name;
    document.title = `${editor.circuit.name} – Breadboard Lab`;
  };
  editor.onChange(() => {
    save();
    showName();
  });
  showName();

  name.onchange = () => {
    const n = name.value.trim();
    if (n) editor.rename(n);
    else showName();
  };
  name.onkeydown = event => {
    if (event.key === 'Enter') name.blur();
  };

  /** Keeps a small picture of the open circuit for the gallery. */
  function photograph() {
    const circuit = editor.circuit;
    if (circuit.items.length) library.setPicture(circuit.id, app.scene.picture(480, 270));
  }
  function open(circuit: Circuit, skipped: string[] = []) {
    act.cancel();
    photograph();
    app.selection = null;
    editor.open(circuit);
    dialog.close();
    if (skipped.length)
      toast(
        `Some parts were left out. ${skipped.slice(0, 3).join(' ')}${skipped.length > 3 ? ` And ${skipped.length - 3} more.` : ''}`,
        10000,
      );
  }

  function draw() {
    const rows = library.list().map(entry => {
      const current = entry.id === editor.circuit.id;
      const input = el('input', { value: entry.name, maxLength: 80 });
      input.setAttribute('aria-label', `Name of ${entry.name}`);
      input.onchange = () => {
        const n = input.value.trim();
        const circuit = current ? editor.circuit : library.load(entry.id)?.circuit;
        if (!n || !circuit) {
          draw();
          return;
        }
        if (current) editor.rename(n);
        else {
          library.save({ ...circuit, name: n });
          save();
        }
        draw();
      };
      const openB = el('button', {
        textContent: current ? 'Open now' : 'Open',
        disabled: current,
        onclick: () => {
          const r = library.load(entry.id);
          if (r) open(r.circuit, r.skipped);
          else toast('This saved circuit can’t be read.');
        },
      });
      const dup = el('button', {
        textContent: 'Duplicate',
        onclick: () => {
          const circuit = current ? editor.circuit : library.load(entry.id)?.circuit;
          if (circuit) open(library.duplicate(circuit));
        },
      });
      const del = el('button', { textContent: 'Delete', className: 'danger' });
      del.onclick = () => {
        if (del.textContent === 'Delete') {
          del.textContent = 'Really delete?';
          return;
        }
        library.remove(entry.id);
        if (current) {
          const next = library.list()[0];
          const r = next && library.load(next.id);
          editor.open(r ? r.circuit : emptyCircuit(library.freeName('My circuit')));
        }
        draw();
      };
      const picture = library.picture(entry.id);
      const shot = el(
        'button',
        {
          className: 'shot',
          onclick: () => {
            if (current) dialog.close();
            else openB.click();
          },
        },
        picture ? el('img', { src: picture, alt: '' }) : 'Empty board',
      );
      shot.setAttribute('aria-label', `Open ${entry.name}`);
      return el(
        'div',
        { className: `save${current ? ' on' : ''}` },
        shot,
        input,
        el('div', { className: 'row' }, openB, dup, del),
      );
    });
    dialog.replaceChildren(
      el(
        'div',
        { className: 'row' },
        el('h2', { textContent: 'My circuits' }),
        el('span', { className: 'grow' }),
        el('button', { textContent: 'New circuit', className: 'primary', onclick: startNew }),
        closeKey(() => dialog.close()),
      ),
      el('div', { className: 'saves' }, ...rows),
      el('h3', { textContent: 'Working examples' }),
      el(
        'div',
        { className: 'examples' },
        ...EXAMPLES.map(x =>
          el(
            'button',
            { className: 'example', onclick: () => openExample(x) },
            el('strong', { textContent: x.name }),
            x.about,
          ),
        ),
      ),
      el(
        'div',
        { className: 'row' },
        el('button', { textContent: 'Export this circuit', onclick: exportNow }),
        el('button', { textContent: 'Import a file', onclick: () => file.click() }),
        el('button', { textContent: 'Save a picture', onclick: savePicture }),
      ),
      el('p', {
        className: 'quiet',
        textContent:
          'Circuits are saved in this browser. Clearing the browser’s data deletes them, so export the ones you want to keep.',
      }),
    );
    dialog.lastElementChild!.setAttribute('style', 'margin-top:14px');
  }
  /** Opens a fresh copy, so an example can't be spoiled. */
  function openExample(x: Example) {
    open({ ...emptyCircuit(library.freeName(x.name)), items: x.items });
    app.scene.view('home');
  }
  const startNew = () => open(emptyCircuit(library.freeName('My circuit')));
  const fileName = () =>
    editor.circuit.name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/[. ]+$/, '') ||
    'circuit';
  function savePicture() {
    el('a', {
      href: app.scene.picture(1920, 1080, 'image/png'),
      download: `${fileName()}.png`,
    }).click();
  }

  function exportNow() {
    const url = URL.createObjectURL(
      new Blob([toJson(editor.circuit)], { type: 'application/json' }),
    );
    el('a', { href: url, download: `${fileName()}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  file.onchange = async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    try {
      const r = fromJson(await f.text(), partDef);
      open({ ...r.circuit, name: library.freeName(r.circuit.name) }, r.skipped);
    } catch (err) {
      dialog.close();
      toast((err as Error).message, 8000);
    }
  };

  const show = () => {
    act.cancel();
    save();
    photograph();
    draw();
    dialog.showModal();
  };
  $('circuits').onclick = show;
  dialog.onclick = event => {
    if (event.target === dialog) dialog.close();
  };
  $('saved').textContent = 'Saves by itself';
  return { open, openExample, show, startNew, exportNow, savePicture };
}
