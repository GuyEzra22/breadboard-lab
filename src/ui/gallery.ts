// The "My circuits" window: saved circuits and examples.
import { emptyCircuit } from '../board/circuit';
import { EXAMPLES } from '../board/examples';
import type { Entry } from '../board/library';
import type { App } from './app';
import type { Circuits } from './circuits';
import { $, closeButton, closeOnBackdrop, el, row, spacer } from './dom';
import type { Interaction } from './interaction';

/** Returns a function that opens the window. */
export function gallery(app: App, act: Interaction, circuits: Circuits) {
  const { editor, library } = app;
  const dialog = $<HTMLDialogElement>('dialog');
  closeOnBackdrop(dialog);

  /** A button that closes the window and then does its job. */
  const action = (text: string, run: () => void, className = '') =>
    el('button', {
      textContent: text,
      className,
      onclick: () => {
        dialog.close();
        run();
      },
    });

  function rename(id: string, name: string) {
    const saved = library.load(id)?.circuit;
    if (name && id === editor.circuit.id) editor.rename(name);
    else if (name && saved) {
      library.save({ ...saved, name });
      // Saving also marks a circuit as the open one, so save the open one last.
      circuits.save();
    }
    draw();
  }
  function duplicate(id: string) {
    const circuit = library.load(id)?.circuit;
    if (circuit) circuits.open(library.duplicate(circuit));
  }
  function remove(id: string) {
    library.remove(id);
    if (id === editor.circuit.id) {
      const [next] = library.list();
      const loaded = next && library.load(next.id);
      editor.open(loaded ? loaded.circuit : emptyCircuit(library.freeName('My circuit')));
    }
    draw();
  }

  function card({ id, name }: Entry) {
    const isOpen = id === editor.circuit.id;
    const open = () => {
      if (!isOpen) circuits.openSaved(id);
    };

    const picture = library.picture(id);
    const shot = action('', open, 'shot');
    shot.replaceChildren(picture ? el('img', { src: picture, alt: '' }) : 'Empty board');
    shot.setAttribute('aria-label', `Open ${name}`);

    const nameField = el('input', { value: name, maxLength: 80 });
    nameField.setAttribute('aria-label', `Name of ${name}`);
    nameField.onchange = () => rename(id, nameField.value.trim());

    const openButton = action(isOpen ? 'Open now' : 'Open', open);
    openButton.disabled = isOpen;
    return el(
      'div',
      { className: isOpen ? 'save on' : 'save' },
      shot,
      nameField,
      row(
        openButton,
        action('Duplicate', () => duplicate(id)),
        deleteButton(() => remove(id)),
      ),
    );
  }

  function draw() {
    dialog.replaceChildren(
      row(
        el('h2', { textContent: 'My circuits' }),
        spacer(),
        action('New circuit', circuits.startNew, 'primary'),
        closeButton(() => dialog.close()),
      ),
      el('div', { className: 'saves' }, ...library.list().map(card)),
      el('h3', { textContent: 'Working examples' }),
      el(
        'div',
        { className: 'examples' },
        ...EXAMPLES.map(example => {
          const button = action('', () => circuits.openExample(example), 'example');
          button.append(el('strong', { textContent: example.name }), example.about);
          return button;
        }),
      ),
      row(
        el('button', { textContent: 'Export this circuit', onclick: circuits.exportFile }),
        action('Import a file', circuits.pickFile),
        el('button', { textContent: 'Save a picture', onclick: circuits.savePicture }),
      ),
      el('p', {
        className: 'quiet',
        textContent:
          'Circuits are saved in this browser. Clearing the browser’s data deletes them, so export the ones you want to keep.',
      }),
    );
  }

  return () => {
    act.cancel();
    circuits.save();
    circuits.photograph();
    draw();
    dialog.showModal();
  };
}

/** Asks once more before deleting. */
function deleteButton(remove: () => void) {
  const button = el('button', { textContent: 'Delete', className: 'danger' });
  let isSure = false;
  button.onclick = () => {
    if (isSure) remove();
    isSure = true;
    button.textContent = 'Really delete?';
  };
  return button;
}
