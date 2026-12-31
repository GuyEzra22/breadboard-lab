// The text of the open files, in Monaco.
import type { Problem } from '../../code/problems';
import { fileNames, type Files } from '../../code/sketch';
import { fileOf, isHeader, LANGUAGE, openHeader, teachCpp, uriOf, type Source } from './language';
import { CODE_FONT, monaco } from './monaco';

export const HEADER_TAB = 'Arduino.h';

interface Listeners {
  source(): Source | null;
  changed(file: string, text: string): void;
  moved(line: number, column: number): void;
  /** The person went to a name that is in another file. */
  opened(file: string): void;
}
export interface Command {
  id: string;
  label: string;
  keys: number[];
  run(): void;
}

export class TextEditor {
  private editor: monaco.editor.IStandaloneCodeEditor;
  private models = new Map<string, monaco.editor.ITextModel>();
  /** Where the person was in each file. */
  private views = new Map<string, monaco.editor.ICodeEditorViewState | null>();
  private current: string | null = null;
  /** True while the app itself puts text in. */
  private isLoading = false;

  constructor(
    host: HTMLElement,
    private listeners: Listeners,
    theme: string,
  ) {
    teachCpp(() => listeners.source());
    // Anything not set here works as in VS Code.
    this.editor = monaco.editor.create(host, {
      model: null,
      theme,
      'semanticHighlighting.enabled': true,
      automaticLayout: true,
      fontFamily: CODE_FONT,
      fontSize: 14,
      tabSize: 2,
      insertSpaces: true,
      detectIndentation: false,
      autoIndent: 'full',
      bracketPairColorization: { enabled: true },
      stickyScroll: { enabled: true },
      renderWhitespace: 'selection',
      wordBasedSuggestions: 'off',
      fixedOverflowWidgets: true,
      minimap: { enabled: false },
    });
    this.editor.onDidChangeCursorPosition(({ position }) =>
      listeners.moved(position.lineNumber, position.column),
    );
    monaco.editor.registerEditorOpener({
      openCodeEditor: (_, uri, place) => {
        const file = isHeader(uri) ? HEADER_TAB : fileOf(uri);
        listeners.opened(file);
        if (place)
          this.goTo('startLineNumber' in place ? place : monaco.Range.fromPositions(place));
        return true;
      },
    });
  }

  addCommands(commands: Command[]) {
    for (const { id, label, keys, run } of commands)
      this.editor.addAction({ id: `bbl.${id}`, label, keybindings: keys, run });
  }

  /** Forgets everything, for the code of another board. */
  clear() {
    this.editor.setModel(null);
    for (const model of this.models.values()) model.dispose();
    this.models.clear();
    this.views.clear();
    this.current = null;
  }

  /** Makes the texts match the files. */
  load(files: Files) {
    this.isLoading = true;
    for (const name of fileNames(files)) {
      const model = this.models.get(name);
      if (!model) this.addModel(name, files[name]!);
      else if (model.getValue() !== files[name]) model.setValue(files[name]!);
    }
    for (const [name, model] of this.models) {
      if (name in files) continue;
      if (this.current === name) this.editor.setModel(null);
      model.dispose();
      this.models.delete(name);
      this.views.delete(name);
    }
    this.isLoading = false;
  }
  private addModel(name: string, text: string) {
    const model = monaco.editor.createModel(text, LANGUAGE, uriOf(name));
    model.setEOL(monaco.editor.EndOfLineSequence.LF);
    model.onDidChangeContent(() => {
      if (!this.isLoading) this.listeners.changed(name, model.getValue());
    });
    this.models.set(name, model);
  }

  show(name: string) {
    const model = name === HEADER_TAB ? openHeader() : this.models.get(name);
    if (!model || this.editor.getModel() === model) return;
    if (this.current) this.views.set(this.current, this.editor.saveViewState());
    this.current = name;
    this.editor.setModel(model);
    this.editor.updateOptions({
      readOnly: name === HEADER_TAB,
      readOnlyMessage: {
        value: 'This file belongs to Arduino. You can read it, but not change it.',
      },
    });
    this.editor.restoreViewState(this.views.get(name) ?? null);
    const { lineNumber, column } = this.editor.getPosition() ?? { lineNumber: 1, column: 1 };
    this.listeners.moved(lineNumber, column);
  }

  showProblems(problems: Problem[]) {
    const { MarkerSeverity } = monaco;
    for (const [name, model] of this.models) {
      const markers = problems.flatMap(({ at, level, text, hint }) => {
        if (at?.file !== name) return [];
        const line = Math.min(at.line, model.getLineCount());
        const word = model.getWordAtPosition({ lineNumber: line, column: at.column });
        return {
          severity: level === 'error' ? MarkerSeverity.Error : MarkerSeverity.Warning,
          message: hint ? `${text}\n${hint}` : text,
          source: 'C++',
          startLineNumber: line,
          endLineNumber: line,
          startColumn: at.column,
          endColumn: at.endColumn ?? word?.endColumn ?? at.column + 1,
        };
      });
      monaco.editor.setModelMarkers(model, 'clang', markers);
    }
  }

  goTo(range: monaco.IRange) {
    this.editor.setPosition({ lineNumber: range.startLineNumber, column: range.startColumn });
    this.editor.revealLineInCenterIfOutsideViewport(range.startLineNumber);
    this.focus();
  }
  goToLine(line: number, column: number) {
    this.goTo(new monaco.Range(line, column, line, column));
  }
  focus() {
    this.editor.focus();
  }
  setTheme(id: string) {
    monaco.editor.setTheme(id);
  }
  setMinimap(enabled: boolean) {
    this.editor.updateOptions({ minimap: { enabled } });
  }
  run(action: string) {
    this.focus();
    void this.editor.getAction(action)?.run();
  }
}

const { KeyMod, KeyCode } = monaco;
export const ctrl = (letter: 'R' | 'U' | 'B' | 'J') => [KeyMod.CtrlCmd | KeyCode[`Key${letter}`]];
export const ctrlShift = (letter: 'M') => [KeyMod.CtrlCmd | KeyMod.Shift | KeyCode[`Key${letter}`]];
