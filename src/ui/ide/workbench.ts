// The place for writing code: files, editor, problems and output around one board. It sits next to the
// bench, or fills the whole window.
import type { Problem } from '../../code/problems';
import { isSameCode, MAIN_FILE, type Files } from '../../code/sketch';
import { partDef } from '../../parts';
import { legVolts, type App } from '../app';
import { $, el, iconButton, row } from '../dom';
import { icon } from '../icons';
import type { Interaction } from '../interaction';
import { LEAST_BENCH_WIDTH, LEAST_CODE_WIDTH } from '../layout';
import { outputPanel, type PanelTab } from './output-panel';
import { fileBadge, sidebar, toolButton } from './sidebar';
import type { TextEditor } from './text-editor';
import { themeMenu } from './theme-menu';
import { paint, themeOf } from './themes';

/** How long to wait after the last key before the code is checked. */
const CHECK_DELAY_MS = 350;
const ROOM_FOR_MINIMAP = 900;
/** The tab of Arduino's own header, which isn't one of the person's files. */
const HEADER_TAB = 'Arduino.h';

type Build = 'verify' | 'upload';

/** `saveCircuit` returns whether it worked. */
export function workbench(app: App, act: Interaction, saveCircuit: () => boolean) {
  const { controllers, editor } = app;
  const root = $('code');

  let id: string | null = null;
  /** The circuit and board whose texts are loaded. */
  let scope = '';
  let active = MAIN_FILE;
  let openTabs = [MAIN_FILE];
  let problems: Problem[] | null = null;
  let building: Build | null = null;
  let lastState = '';
  /** The Serial Monitor opens by itself the first time that a program prints something. */
  let isFirstText = false;
  let textBefore = 0;
  let cursor = { line: 1, column: 1 };
  let text: TextEditor | null = null;
  let isLoadingText = false;

  const item = () => editor.item(id)!;
  const def = () => partDef(item().part)!;
  const files = () => controllers.sketch(id!).files;
  const isFull = () => app.settings.codeFullScreen;

  // ---------- what is on the screen
  const tabs = el('div', { className: 'ide-tabs' });
  tabs.setAttribute('role', 'tablist');
  const host = el(
    'div',
    { className: 'ide-text' },
    el('p', { textContent: 'Opening the editor…' }),
  );
  const panel = outputPanel({
    goTo,
    close: () => togglePanel(),
    send: line => controllers.type(id!, line),
  });
  const side = sidebar({
    open: openFile,
    add: name => {
      const guard = `#pragma once\n\n`;
      save({ ...files(), [name]: name.endsWith('.h') ? guard : '' });
      openFile(name);
    },
    rename: renameFile,
    remove: name => void removeFile(name),
    pointAt: pin => {
      const index = pin && id ? def().pins.findIndex(leg => leg.id === pin) : -1;
      act.pointAt(index < 0 ? null : item().holes[index]!);
    },
  });

  const verify = iconButton({
    icon: 'check',
    label: 'Verify',
    title: 'Check the whole sketch (Ctrl+R)',
    onclick: () => void build('verify'),
  });
  const upload = iconButton({
    icon: 'upload',
    label: 'Upload',
    title: 'Put it on the board and run it (Ctrl+U)',
    className: 'upload',
    onclick: () => void build('upload'),
  });
  const reset = iconButton({
    icon: 'turn',
    label: 'Reset',
    title: 'Start the code again',
    onclick: () => controllers.restart(id!),
  });
  const usb = iconButton({
    icon: 'usb',
    label: '',
    title: 'The cable between the computer and the board',
    onclick: () => app.setProp(id!, 'usb', !item().props.usb),
  });
  const board = el('div', { className: 'ide-board' });
  const themes = themeMenu(app);
  const sideToggle = toolButton('sidebar', 'Files and pins (Ctrl+B)', toggleSide);
  const panelToggle = toolButton('panel', 'Problems and output (Ctrl+J)', () => togglePanel());
  const full = toolButton('full', '', toggleFull);
  const close = toolButton('close', 'Close the code', () => app.showCode(null));

  const state = el('span', { className: 'state' });
  state.setAttribute('role', 'status');
  const problemCount = el('button', { onclick: () => togglePanel('problems') });
  const place = el('button', {
    title: 'Go to a line',
    onclick: () => text?.run('editor.action.gotoLine'),
  });
  const boardName = el('span');

  const grip = el('div', { className: 'ide-grip', title: 'Drag to change the width' });
  root.append(
    grip,
    el(
      'header',
      { className: 'ide-bar' },
      verify,
      upload,
      board,
      el('span', { className: 'grow' }),
      reset,
      usb,
      row(themes.button, sideToggle, panelToggle, full, close),
    ),
    el(
      'div',
      { className: 'ide-body' },
      side.box,
      el('div', { className: 'ide-main' }, tabs, host, panel.box),
    ),
    el(
      'footer',
      { className: 'ide-status' },
      state,
      problemCount,
      el('span', { className: 'grow' }),
      place,
      el('span', { textContent: 'Spaces: 2' }),
      el('span', { textContent: 'C++' }),
      boardName,
    ),
    themes.menu,
  );

  // ---------- the text
  /** Monaco is big, so it only loads once someone opens the code. */
  async function loadText() {
    if (text || isLoadingText) return;
    isLoadingText = true;
    try {
      await createText();
    } catch {
      host.replaceChildren(
        el('p', { textContent: 'The editor could not open. Reload the page and try again.' }),
      );
    } finally {
      isLoadingText = false;
    }
  }
  async function createText() {
    const [{ TextEditor, ctrl, ctrlShift }] = await Promise.all([
      import('./text-editor'),
      // It measures its letters once, so the font has to be there by then.
      import('@fontsource/jetbrains-mono/latin-400.css'),
      import('@fontsource/jetbrains-mono/latin-400-italic.css'),
    ]);
    await document.fonts.load('14px "JetBrains Mono"').catch(() => undefined);
    host.replaceChildren();
    const listeners = {
      source: () => (id ? { files: files(), controller: def().controller! } : null),
      changed: (file: string, value: string) => save({ ...files(), [file]: value }),
      moved: (line: number, column: number) => {
        cursor = { line, column };
        showPlace();
      },
      opened: openFile,
    };
    text = new TextEditor(host, listeners, themeOf(app.settings.codeTheme).id);
    text.addCommands([
      {
        id: 'verify',
        label: 'Verify the sketch',
        keys: ctrl('R'),
        run: () => void build('verify'),
      },
      {
        id: 'upload',
        label: 'Upload to the board',
        keys: ctrl('U'),
        run: () => void build('upload'),
      },
      { id: 'files', label: 'Show or hide the files', keys: ctrl('B'), run: toggleSide },
      { id: 'panel', label: 'Show or hide the output', keys: ctrl('J'), run: () => togglePanel() },
      {
        id: 'serial',
        label: 'Open the Serial Monitor',
        keys: ctrlShift('M'),
        run: () => togglePanel('serial'),
      },
      { id: 'full', label: 'Full screen on or off', keys: [], run: toggleFull },
      { id: 'theme', label: 'Color theme', keys: [], run: themes.open },
      { id: 'new', label: 'New file', keys: [], run: addFile },
      { id: 'reset', label: 'Reset the board', keys: [], run: () => controllers.restart(id!) },
    ]);
    // For browser checks, like window.bbl.
    if (import.meta.env.DEV) Object.assign(window, { bblText: text });
    if (id) {
      text.load(files());
      text.show(active);
      text.showProblems(problems ?? []);
      text.setMinimap(root.offsetWidth > ROOM_FOR_MINIMAP);
      text.focus();
    }
  }

  function save(changed: Files) {
    const { uploaded } = controllers.sketch(id!);
    editor.setCode(id!, { files: changed, ...(uploaded && { uploaded }) });
  }
  function openFile(name: string) {
    if (!openTabs.includes(name)) openTabs = [...openTabs, name];
    active = name;
    text?.show(name);
    show();
    text?.focus();
  }
  function closeTab(name: string) {
    const index = openTabs.indexOf(name);
    openTabs = openTabs.filter(other => other !== name);
    if (!openTabs.length) openTabs = [MAIN_FILE];
    if (active === name) openFile(openTabs[Math.max(0, index - 1)]!);
    else show();
  }
  function renameFile(name: string, newName: string) {
    const { [name]: content, ...others } = files();
    openTabs = openTabs.map(tab => (tab === name ? newName : tab));
    if (active === name) active = newName;
    save({ ...others, [newName]: content! });
    openFile(active);
  }
  async function removeFile(name: string) {
    if (files()[name]!.trim() && !(await isSure(name))) return;
    const { [name]: _, ...others } = files();
    save(others);
    if (openTabs.includes(name)) closeTab(name);
  }
  function goTo({ file, line, column }: NonNullable<Problem['at']>) {
    openFile(file);
    text?.goToLine(line, column);
  }

  // ---------- checking and building
  let timer = 0;
  /** Counts the changes, so that an answer about older code is thrown away. */
  let version = 0;
  function checkSoon() {
    version++;
    clearTimeout(timer);
    timer = window.setTimeout(() => void check(), CHECK_DELAY_MS);
  }
  async function check() {
    if (!id || building) return;
    const asked = version;
    const { findProblems } = await import('../../code/analyze');
    if (!id) return;
    const found = await findProblems(files(), def().controller!);
    if (asked === version && !building) showProblems(found);
  }
  function showProblems(found: Problem[] | null) {
    problems = found;
    text?.showProblems(found ?? []);
    panel.showProblems(found);
    showCounts();
  }

  async function build(kind: Build) {
    if (building || !id) return;
    const board = id;
    const builtIn = scope;
    const { name } = def();
    app.sound.play('press');
    togglePanel('output');
    if (kind === 'upload' && !controllers.isOn(board)) {
      panel.write(`No ${name} found. Plug in its USB cable, then press Upload.`, 'bad');
      return;
    }
    building = kind;
    show();
    panel.write(`Building ${Object.keys(files()).join(', ')} for the ${name}…`);
    const started = performance.now();
    const found = await controllers[kind](board).catch((error: Error): Problem[] => [
      { level: 'error', text: `The app could not build this code. ${error.message}` },
    ]);
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    building = null;
    // Another circuit can be open by now, also one with a board of the same name.
    if (scope !== builtIn) {
      show();
      checkSoon();
      return;
    }
    if (found.length) {
      showProblems(found);
      const errors = found.filter(({ level }) => level === 'error').length;
      panel.write(`Stopped: ${countText(errors, 'error')}. See Problems.`, 'bad');
      togglePanel('problems');
    } else {
      panel.write(`Built in ${seconds} s.`, 'good');
      if (kind === 'upload') {
        panel.write(`Uploaded to the ${name}.`, 'good');
        isFirstText = true;
        textBefore = controllers.serial(board).version;
      }
      checkSoon();
    }
    show();
  }

  // ---------- the layout
  /** The name is typed in the list of files, so that has to be there. */
  function addFile() {
    if (!app.settings.codeSidebar) toggleSide();
    side.addFile();
  }
  function toggleSide() {
    app.changeSettings({ codeSidebar: !app.settings.codeSidebar });
  }
  /** Without a tab it switches the panel on or off. With one, it makes sure that tab is there. */
  function togglePanel(tab?: PanelTab) {
    if (tab) panel.show(tab);
    const isWanted = !!tab || !app.settings.codePanel;
    if (isWanted !== app.settings.codePanel) app.changeSettings({ codePanel: isWanted });
  }
  function toggleFull() {
    app.changeSettings({ codeFullScreen: !isFull() });
    text?.focus();
  }
  grip.onpointerdown = event => {
    event.preventDefault();
    grip.setPointerCapture(event.pointerId);
    grip.onpointermove = ({ clientX }) => {
      const most = innerWidth - LEAST_BENCH_WIDTH;
      const width = Math.max(LEAST_CODE_WIDTH, Math.min(most, innerWidth - clientX));
      app.changeSettings({ codeWidth: Math.round(width) });
    };
  };
  grip.onpointerup = grip.onpointercancel = () => {
    grip.onpointermove = null;
  };
  new ResizeObserver(() => text?.setMinimap(root.offsetWidth > ROOM_FOR_MINIMAP)).observe(root);

  // Before the editor and the browser: Ctrl+R would load the page again, and Ctrl+S would save it.
  const keys: Record<string, () => void> = {
    r: () => void build('verify'),
    u: () => void build('upload'),
    b: toggleSide,
    j: () => togglePanel(),
    s: () => {
      if (saveCircuit()) panel.write('Saved. The app also saves your code by itself.');
      else
        panel.write(
          'Not saved: the browser’s storage is full or blocked. Export this circuit to keep it.',
          'bad',
        );
      togglePanel('output');
    },
  };
  addEventListener(
    'keydown',
    event => {
      const isHere = isFull() || root.contains(event.target as Node);
      const isPlainCtrl = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey;
      const run = keys[event.key.toLowerCase()];
      if (!id || !isHere || !isPlainCtrl || !run || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      event.stopPropagation();
      run();
    },
    { capture: true },
  );

  // ---------- keeping the screen up to date
  function showPlace() {
    place.textContent = `Ln ${cursor.line}, Col ${cursor.column}`;
  }
  function showCounts() {
    const count = (level: Problem['level']) =>
      problems?.filter(problem => problem.level === level).length ?? 0;
    const [errors, warnings] = [count('error'), count('warning')];
    problemCount.replaceChildren(icon('error'), String(errors), icon('warning'), String(warnings));
    problemCount.classList.toggle('bad', errors > 0);
    problemCount.title = `${countText(errors, 'error')}, ${countText(warnings, 'warning')}`;
  }
  function tab(name: string) {
    const { uploaded } = controllers.sketch(id!);
    const isNew = name !== HEADER_TAB && files()[name] !== uploaded?.[name];
    const open = el(
      'button',
      {
        onclick: () => openFile(name),
        title: isNew ? `${name}: changed since the last upload` : name,
      },
      fileBadge(name),
      name,
      ...(isNew ? [el('i', { className: 'changed' })] : []),
    );
    open.setAttribute('role', 'tab');
    open.setAttribute('aria-selected', String(name === active));
    const box = el('div', { className: name === active ? 'tab on' : 'tab' }, open);
    if (openTabs.length > 1) box.append(toolButton('close', `Close ${name}`, () => closeTab(name)));
    return box;
  }

  function stateNow(): [kind: string, text: string] {
    if (building) return ['busy', 'Building…'];
    if (!controllers.isOn(id!)) return ['off', 'No power'];
    const { files, uploaded } = controllers.sketch(id!);
    if (!uploaded) return ['on', 'On, no code yet'];
    const program = controllers.program(id!);
    if (program?.state === 'stopped') return ['bad', 'Crashed'];
    if (program?.state !== 'running') return ['busy', 'Starting…'];
    return ['good', isSameCode(files, uploaded) ? 'Running' : 'Running your last upload'];
  }
  function logState(kind: string) {
    if (building || kind === lastState) return;
    const was = lastState;
    lastState = kind;
    if (kind === 'good') panel.write('Your code is running.', 'good');
    if (kind === 'off' && was === 'good') panel.write('No power. Your code stopped.', 'bad');
    if (kind !== 'bad') return;
    panel.write(controllers.program(id!)!.reason!, 'bad');
    // Not from inside this update: it would start another one.
    queueMicrotask(() => togglePanel('output'));
  }

  /** What changes all the time while the code runs. */
  function showLive() {
    if (!id) return;
    const board = id;
    const isOn = controllers.isOn(board);
    side.showPins(def().controller!, isOn ? app.programs.pins.get(board) : undefined, leg =>
      legVolts(app.sim, board, leg),
    );
    const log = controllers.serial(board);
    panel.showSerial(log, controllers.program(board)?.state === 'running');
    if (!isFirstText || log.isEmpty || log.version === textBefore) return;
    isFirstText = false;
    if (panel.tab() === 'output') togglePanel('serial');
  }

  function show() {
    id = app.codeOf;
    root.hidden = !id;
    document.body.classList.toggle('coding', !!id);
    document.body.classList.toggle('code-full', !!id && isFull());
    if (!id) return;
    const { name } = def();
    const newScope = `${editor.circuit.id}/${id}`;
    if (newScope !== scope) startOver(newScope);

    const { codeSidebar, codePanel, codeTheme } = app.settings;
    const theme = themeOf(codeTheme);
    paint(root, theme);
    themes.show(theme);
    text?.setTheme(theme.id);
    root.classList.toggle('no-side', !codeSidebar);
    root.classList.toggle('no-panel', !codePanel);
    sideToggle.setAttribute('aria-pressed', String(codeSidebar));
    panelToggle.setAttribute('aria-pressed', String(codePanel));
    const fullLabel = isFull() ? 'Back to the bench' : 'Full screen';
    full.title = fullLabel;
    full.setAttribute('aria-label', fullLabel);
    full.replaceChildren(icon(isFull() ? 'split' : 'full'));

    const [kind, stateText] = stateNow();
    logState(kind);
    board.replaceChildren(
      el('i', { className: `lamp ${kind}` }),
      el('b', { textContent: name }),
      el('span', { textContent: stateText }),
    );
    state.replaceChildren(el('i', { className: `lamp ${kind}` }), stateText);
    verify.disabled = upload.disabled = !!building;
    reset.disabled = !controllers.isOn(id);
    const isPlugged = !!item().props.usb;
    usb.replaceChildren(icon('usb'), isPlugged ? 'Unplug USB' : 'Plug in USB');
    usb.classList.toggle('unplugged', !isPlugged);
    boardName.textContent = `${name} ${isPlugged ? 'on USB' : 'not connected'}`;
    tabs.replaceChildren(...openTabs.map(tab));
    side.showFiles(files(), active);
    for (const note of controllers.program(id)?.notes.splice(0) ?? []) panel.write(note, 'note');
    showLive();
    showPlace();
    showCounts();
  }

  function startOver(newScope: string) {
    scope = newScope;
    active = MAIN_FILE;
    openTabs = [MAIN_FILE];
    lastState = '';
    isFirstText = true;
    textBefore = 0;
    showProblems(null);
    if (text) {
      text.clear();
      text.load(files());
      text.show(active);
    } else void loadText();
    checkSoon();
  }

  app.onChange(show);
  app.onReadings(showLive);
  editor.onCodeChange(() => {
    if (!id) return;
    text?.load(files());
    checkSoon();
    show();
  });
}

const countText = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Deleting a file can't be undone, so it asks first. */
function isSure(name: string): Promise<boolean> {
  const dialog = el('dialog', { className: 'sure' });
  dialog.append(
    el('h2', { textContent: `Delete ${name}?` }),
    el('p', { textContent: 'Its code will be gone. You can’t undo this.' }),
    row(
      el('button', {
        textContent: 'Delete',
        className: 'danger',
        onclick: () => dialog.close('yes'),
      }),
      el('button', { textContent: 'Keep it', onclick: () => dialog.close(), autofocus: true }),
    ),
  );
  document.body.append(dialog);
  dialog.showModal();
  return new Promise(resolve => {
    dialog.onclose = () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    };
  });
}
