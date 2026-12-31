// The open circuit's name, saving, and moving circuits in and out of the app.
import { emptyCircuit, type Circuit } from '../board/circuit';
import type { Example } from '../board/examples';
import { MAIN_FILE } from '../code/sketch';
import type { OwnPart } from '../parts/own';
import { fromJson, toJson } from '../board/file';
import { partDef } from '../parts';
import type { App } from './app';
import { $, el, toast } from './dom';
import type { Interaction } from './interaction';

const GALLERY_PICTURE = { width: 480, height: 270 };
const DOWNLOAD_PICTURE = { width: 1920, height: 1080 };
const MAX_REASONS = 3;
// eslint-disable-next-line no-control-regex -- Windows doesn't allow control characters either
const NOT_IN_FILE_NAMES = /[<>:"/\\|?*\u0000-\u001f]/g;

export function circuits(app: App, act: Interaction) {
  const { editor, library } = app;
  const nameField = $<HTMLInputElement>('name');
  const filePicker = $<HTMLInputElement>('file');
  const status = $('saved');

  /** Returns whether it worked. */
  function save(): boolean {
    try {
      library.save(editor.circuit);
      status.textContent = 'Saved';
      return true;
    } catch {
      status.textContent = 'Not saved';
      toast('The browser’s storage is full or blocked. Export this circuit to keep it.', 9000);
      return false;
    }
  }
  function showName() {
    nameField.value = editor.circuit.name;
    document.title = `${editor.circuit.name} – Breadboard Lab`;
  }

  /** Keeps a small picture of the open circuit for the "My circuits" window. */
  function photograph() {
    const { id, items } = editor.circuit;
    if (items.length) library.setPicture(id, app.scene.picture(GALLERY_PICTURE));
  }

  function open(circuit: Circuit, skipped: string[] = [], ownParts: OwnPart[] = []) {
    act.cancel();
    photograph();
    app.addOwnParts(ownParts);
    app.selection = null;
    editor.open(circuit);
    if (!skipped.length) return;
    const more = skipped.length - MAX_REASONS;
    const reasons = skipped.slice(0, MAX_REASONS).join(' ');
    toast(`Some parts were left out. ${reasons}${more > 0 ? ` And ${more} more.` : ''}`, 10000);
  }
  function openSaved(id: string) {
    const loaded = library.load(id);
    if (loaded) open(loaded.circuit, loaded.skipped, loaded.ownParts);
    else toast('This saved circuit can’t be read.');
  }
  /** Opens a fresh copy, so an example can't be spoiled. */
  function openExample(example: Example) {
    const { items, code } = example;
    const sketches = Object.entries(code ?? {}).map(([id, text]) => {
      const files = { [MAIN_FILE]: text };
      return [id, { files, uploaded: files }] as const;
    });
    open({
      ...emptyCircuit(library.freeName(example.name)),
      items,
      ...(code && { code: Object.fromEntries(sketches) }),
    });
    if (sketches[0]) app.showCode(sketches[0][0]);
    app.scene.view('home');
  }
  const startNew = () => open(emptyCircuit(library.freeName('My circuit')));

  function download(href: string, extension: string) {
    const safeName = editor.circuit.name.replace(NOT_IN_FILE_NAMES, '-').replace(/[. ]+$/, '');
    el('a', { href, download: `${safeName || 'circuit'}.${extension}` }).click();
  }
  const savePicture = () => download(app.scene.picture(DOWNLOAD_PICTURE, 'image/png'), 'png');
  function exportFile() {
    const url = URL.createObjectURL(
      new Blob([toJson(editor.circuit, partDef)], { type: 'application/json' }),
    );
    download(url, 'json');
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  async function importFile(file: File) {
    try {
      const { circuit, skipped, ownParts } = fromJson(await file.text(), partDef);
      open({ ...circuit, name: library.freeName(circuit.name) }, skipped, ownParts);
    } catch (error) {
      toast((error as Error).message, 8000);
    }
  }

  nameField.onchange = () => {
    const name = nameField.value.trim();
    if (name) editor.rename(name);
    else showName();
  };
  nameField.onkeydown = event => {
    if (event.key === 'Enter') nameField.blur();
  };
  filePicker.onchange = () => {
    const file = filePicker.files?.[0];
    if (file) void importFile(file);
    filePicker.value = '';
  };
  editor.onCodeChange(save);
  editor.onChange(() => {
    save();
    showName();
  });
  showName();
  status.textContent = 'Saves by itself';

  return {
    open,
    openSaved,
    openExample,
    startNew,
    save,
    photograph,
    savePicture,
    exportFile,
    pickFile: () => filePicker.click(),
  };
}
export type Circuits = ReturnType<typeof circuits>;
