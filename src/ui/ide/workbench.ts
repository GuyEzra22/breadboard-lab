// The place for writing code: files, editor, problems and output around one board. It sits next to the
// bench, or fills the whole window.
import type { Problem } from '../../code/problems';
import { isSameCode, type Files } from '../../code/sketch';
import { partDef } from '../../parts';
import { legVolts } from '../../sim/simulate';
import type { App } from '../app';
import { $, el } from '../dom';
import type { Interaction } from '../interaction';
import { LEAST_BENCH_WIDTH, LEAST_CODE_WIDTH } from '../layout';
import { boardBar } from './board-bar';
import { builder } from './builder';
import { fileTabs } from './file-tabs';
import { outputPanel, type PanelTab } from './output-panel';
import { sidebar } from './sidebar';
import { isSure } from './sure';
import type { TextEditor } from './text-editor';
import { themeMenu } from './theme-menu';
import { paint, themeOf } from './themes';

const ROOM_FOR_MINIMAP = 900;
/** The tab of Arduino's own header, which isn't one of the person's files. */
const HEADER_TAB = 'Arduino.h';

/** `saveCircuit` returns whether it worked. */
export function workbench(app: App, act: Interaction, saveCircuit: () => boolean) {
  const { controllers, editor } = app;
  const root = $('code');

  let id: string | null = null;
  /** The circuit and board whose texts are loaded. */
  let scope = '';
  let problems: Problem[] | null = null;
  let lastState = '';
  /** The Serial Monitor opens by itself the first time that a program prints something. */
  let isFirstText = false;
  let textBefore = 0;
  let text: TextEditor | null = null;
  let isLoadingText = false;

  const item = () => editor.item(id)!;
  const def = () => partDef(item().part)!;
  const files = () => controllers.sketch(id!).files;
  const isFull = () => app.settings.codeFullScreen;

  // ---------- what is on the screen
  const tabs = fileTabs({
    open: openFile,
    closed: show,
    isNew: name =>
      name !== HEADER_TAB && files()[name] !== controllers.sketch(id!).uploaded?.[name],
  });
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

  const { build, checkSoon, isBuilding } = builder(app, panel, {
    open: () => (id ? { board: id, scope, def: def(), files: files() } : null),
    showPanel: togglePanel,
    showProblems,
    uploaded(board) {
      isFirstText = true;
      textBefore = controllers.serial(board).version;
    },
    changed: show,
  });
  const themes = themeMenu(app);
  const bar = boardBar(
    {
      build: kind => void build(kind),
      reset: () => controllers.restart(id!),
      toggleUsb: () => app.setProp(id!, 'usb', !item().props.usb),
      toggleSide,
      togglePanel: () => togglePanel(),
      toggleFull,
      close: () => app.showCode(null),
      showProblems: () => togglePanel('problems'),
      goToLine: () => text?.run('editor.action.gotoLine'),
    },
    themes.button,
  );

  const grip = el('div', { className: 'ide-grip', title: 'Drag to change the width' });
  root.append(
    grip,
    bar.top,
    el(
      'div',
      { className: 'ide-body' },
      side.box,
      el('div', { className: 'ide-main' }, tabs.box, host, panel.box),
    ),
    bar.bottom,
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
        bar.showPlace(line, column);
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
      text.show(tabs.active());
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
    tabs.add(name);
    text?.show(name);
    show();
    text?.focus();
  }
  function renameFile(name: string, newName: string) {
    const { [name]: content, ...others } = files();
    tabs.rename(name, newName);
    save({ ...others, [newName]: content! });
    openFile(tabs.active());
  }
  async function removeFile(name: string) {
    if (files()[name]!.trim() && !(await isSure(name))) return;
    const { [name]: _, ...others } = files();
    save(others);
    tabs.remove(name);
  }
  function goTo({ file, line, column }: NonNullable<Problem['at']>) {
    openFile(file);
    text?.goToLine(line, column);
  }

  function showProblems(found: Problem[] | null) {
    problems = found;
    text?.showProblems(found ?? []);
    panel.showProblems(found);
    bar.showCounts(found ?? []);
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
  function stateNow(): [kind: string, text: string] {
    if (isBuilding()) return ['busy', 'Building…'];
    if (!controllers.isOn(id!)) return ['off', 'No power'];
    const { files, uploaded } = controllers.sketch(id!);
    if (!uploaded) return ['on', 'On, no code yet'];
    const program = controllers.program(id!);
    if (program?.state === 'stopped') return ['bad', 'Crashed'];
    if (program?.state !== 'running') return ['busy', 'Starting…'];
    return ['good', isSameCode(files, uploaded) ? 'Running' : 'Running your last upload'];
  }
  function logState(kind: string) {
    if (isBuilding() || kind === lastState) return;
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

    const [kind, stateText] = stateNow();
    logState(kind);
    bar.show({
      name,
      kind,
      text: stateText,
      isBuilding: isBuilding(),
      isOn: controllers.isOn(id),
      isPlugged: !!item().props.usb,
      hasSide: codeSidebar,
      hasPanel: codePanel,
      isFull: isFull(),
    });
    tabs.show();
    side.showFiles(files(), tabs.active());
    for (const note of controllers.program(id)?.notes.splice(0) ?? []) panel.write(note, 'note');
    showLive();
  }

  function startOver(newScope: string) {
    scope = newScope;
    tabs.reset();
    bar.showPlace(1, 1);
    lastState = '';
    isFirstText = true;
    textBefore = 0;
    showProblems(null);
    if (text) {
      text.clear();
      text.load(files());
      text.show(tabs.active());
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
