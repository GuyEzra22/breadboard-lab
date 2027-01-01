// What the editor knows about C++: it asks the compiler, and adds short explanations.
import { complete, signatures, type Completion, type Place } from '../../code/analyze';
import { arduinoDoc } from '../../code/arduino-docs';
import { ARDUINO_HEADER } from '../../code/clang';
import { LIBRARY_HEADERS } from '../../code/library-files';
import { blankOut, fileNames, MAIN_FILE, type Files } from '../../code/sketch';
import { symbolsOf, type CodeSymbol } from '../../code/symbols';
import type { ControllerDef } from '../../parts/types';
import { monaco } from './monaco';

type Model = monaco.editor.ITextModel;
type Position = monaco.Position;
const { languages } = monaco;

export interface Source {
  files: Files;
  controller: ControllerDef;
}

export const LANGUAGE = 'cpp';
const HEADER = monaco.Uri.parse('core:///Arduino.h');
export const uriOf = (file: string) => monaco.Uri.parse(`sketch:///${file}`);
export const fileOf = (uri: monaco.Uri) => uri.path.slice(1);
export const isHeader = (uri: monaco.Uri) => uri.scheme === HEADER.scheme;

export const openHeader = () =>
  monaco.editor.getModel(HEADER) ?? monaco.editor.createModel(ARDUINO_HEADER, LANGUAGE, HEADER);

const SNIPPETS: [name: string, about: string, text: string][] = [
  ['if', 'Do something only when it’s true', 'if (${1:condition}) {\n\t$0\n}'],
  ['else', 'Otherwise do this', 'else {\n\t$0\n}'],
  ['for', 'Repeat a number of times', 'for (int ${1:i} = 0; $1 < ${2:10}; $1++) {\n\t$0\n}'],
  ['while', 'Repeat as long as it’s true', 'while (${1:condition}) {\n\t$0\n}'],
  [
    'switch',
    'Pick one of several cases',
    'switch (${1:value}) {\n\tcase ${2:1}:\n\t\t$0\n\t\tbreak;\n}',
  ],
];
const LIBRARIES = [
  'Arduino.h',
  ...LIBRARY_HEADERS,
  'algorithm',
  'array',
  'cmath',
  'functional',
  'map',
  'string',
  'vector',
];

// clang-format's settings in the Arduino editor.
const ARDUINO_STYLE = JSON.stringify({
  BasedOnStyle: 'LLVM',
  IndentWidth: 2,
  ColumnLimit: 0,
  AllowShortFunctionsOnASingleLine: 'Empty',
  IndentCaseLabels: true,
  SpacesBeforeTrailingComments: 2,
});

/** False inside a comment or a text. */
function isCode(model: Model, offset: number): boolean {
  const text = model.getValue();
  const before = offset - 1;
  return /\s/.test(text[before] ?? ' ') || blankOut(text)[before] !== ' ';
}

const headerSymbols = symbolsOf(ARDUINO_HEADER, true);

/** Where a name is made: in the person's files first, then in Arduino's. */
function findSymbol(files: Files, name: string): { symbol: CodeSymbol; uri: monaco.Uri } | null {
  for (const file of fileNames(files)) {
    const symbol = symbolsOf(files[file]!, file.endsWith('.h')).find(other => other.name === name);
    if (symbol) return { symbol, uri: uriOf(file) };
  }
  const symbol = headerSymbols.find(other => other.name === name);
  return symbol ? { symbol, uri: HEADER } : null;
}

/** The function whose ( ) the cursor is in. */
function openCall(code: string, offset: number) {
  let depth = 0;
  let commas = 0;
  for (let i = offset - 1; i >= 0; i--) {
    const char = code[i]!;
    if (';{}'.includes(char)) return null;
    if (char === ')') depth++;
    if (char === ',' && depth === 0) commas++;
    if (char === '(' && depth-- === 0) {
      const name = /([A-Za-z_]\w*)\s*$/.exec(code.slice(0, i))?.[1];
      return name ? { name, start: i + 1, commas } : null;
    }
  }
  return null;
}

export function teachCpp(source: () => Source | null) {
  const { CompletionItemKind: Kind, CompletionItemInsertTextRule: Rule } = languages;

  function kindOf({ type, isFunction }: Completion) {
    if (isFunction) return Kind.Function;
    return type ? Kind.Variable : Kind.Constant;
  }
  const rank = (name: string, own: Set<string>) => {
    if (own.has(name)) return '0';
    return arduinoDoc(name) ? '1' : '2';
  };

  languages.registerCompletionItemProvider(LANGUAGE, {
    triggerCharacters: ['.', '>', ':', '"', '<'],
    async provideCompletionItems(model, position, context) {
      const now = source();
      if (!now || isHeader(model.uri)) return null;
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: position.column,
      };
      const line = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1);
      const include = /^\s*#\s*include\s*(["<])$/.exec(line);
      if (include) {
        const own = Object.keys(now.files).filter(name => name.endsWith('.h'));
        const names = include[1] === '"' ? own : LIBRARIES;
        const kind = Kind.File;
        return { suggestions: names.map(label => ({ label, insertText: label, kind, range })) };
      }
      const isMember = /(?:\.|->|::)$/.test(line);
      const isTriggered = context.triggerCharacter !== undefined;
      if (isTriggered && !isMember) return null;
      const start = model.getOffsetAt({
        lineNumber: position.lineNumber,
        column: word.startColumn,
      });
      if (!isCode(model, start)) return null;

      const place = placeOf(model, position.with(undefined, word.startColumn));
      const found = await complete(now.files, now.controller, place);
      const own = new Set(
        Object.values(now.files).flatMap(text => symbolsOf(text).map(s => s.name)),
      );
      const wantsHidden = word.word.startsWith('_');
      const suggestions: monaco.languages.CompletionItem[] = found
        .filter(({ name }) => wantsHidden || !name.startsWith('_'))
        .filter(({ name }) => isMember || !SNIPPETS.some(([snippet]) => snippet === name))
        .map(completion => {
          const { name, type, parameters, isFunction } = completion;
          const about = arduinoDoc(name);
          const hasParameters = isFunction && !parameters.startsWith('()');
          return {
            label: { label: name, detail: parameters, description: type },
            kind: kindOf(completion),
            insertText: isFunction ? `${name}(${hasParameters ? '$0)' : ')$0'}` : name,
            insertTextRules: isFunction ? Rule.InsertAsSnippet : undefined,
            documentation: about && { value: about },
            sortText: `${isMember ? '' : rank(name, own)}${name}`,
            command: hasParameters
              ? { id: 'editor.action.triggerParameterHints', title: 'Show the parameters' }
              : undefined,
            range,
          };
        });
      if (!isMember)
        for (const [label, detail, insertText] of SNIPPETS)
          suggestions.push({
            label: { label, description: detail },
            kind: Kind.Snippet,
            insertText,
            insertTextRules: Rule.InsertAsSnippet,
            sortText: `0${label}`,
            range,
          });
      return { suggestions };
    },
  });

  languages.registerSignatureHelpProvider(LANGUAGE, {
    signatureHelpTriggerCharacters: ['(', ','],
    signatureHelpRetriggerCharacters: [')'],
    async provideSignatureHelp(model, position) {
      const now = source();
      const offset = model.getOffsetAt(position);
      const call = now && !isHeader(model.uri) && openCall(blankOut(model.getValue()), offset);
      if (!call) return null;
      const place = placeOf(model, model.getPositionAt(call.start));
      const found = await signatures(now.files, now.controller, place);
      if (!found.length) return null;
      const fits = found.findIndex(({ parameters }) => parameters.length > call.commas);
      const about = arduinoDoc(call.name);
      return {
        value: {
          activeSignature: Math.max(0, fits),
          activeParameter: call.commas,
          signatures: found.map(({ label, parameters }) => ({
            label,
            parameters: parameters.map(parameter => ({ label: parameter })),
            documentation: about ? { value: about } : undefined,
          })),
        },
        dispose: () => undefined,
      };
    },
  });

  languages.registerHoverProvider(LANGUAGE, {
    provideHover(model, position) {
      const word = model.getWordAtPosition(position)?.word;
      const now = source();
      if (!word || !now || !isCode(model, model.getOffsetAt(position) + 1)) return null;
      const symbol = findSymbol(now.files, word)?.symbol;
      const pins = new Map(Object.entries({ ...now.controller.pinNames, ...now.controller.gpio }));
      const gpio = pins.get(word);
      const about =
        arduinoDoc(word) ?? (gpio === undefined ? undefined : `Pin ${word} is GPIO ${gpio}.`);
      const contents = [
        ...(symbol ? [{ value: `\`\`\`cpp\n${symbol.text}\n\`\`\`` }] : []),
        ...(about ? [{ value: about }] : []),
      ];
      return contents.length ? { contents } : null;
    },
  });

  languages.registerDefinitionProvider(LANGUAGE, {
    provideDefinition(model, position) {
      const word = model.getWordAtPosition(position)?.word;
      const now = source();
      const found = word && now ? findSymbol(now.files, word) : null;
      if (!found) return null;
      const { symbol, uri } = found;
      const target = isHeader(uri) ? openHeader() : monaco.editor.getModel(uri);
      return target && { uri, range: rangeOf(target, symbol) };
    },
  });

  const { SymbolKind } = languages;
  const symbolKinds = {
    function: SymbolKind.Function,
    class: SymbolKind.Class,
    constant: SymbolKind.Constant,
    variable: SymbolKind.Variable,
  };
  languages.registerDocumentSymbolProvider(LANGUAGE, {
    provideDocumentSymbols: model =>
      symbolsOf(model.getValue(), isHeader(model.uri)).map(symbol => ({
        name: symbol.name,
        detail: '',
        kind: symbolKinds[symbol.kind],
        tags: [],
        range: rangeOf(model, symbol),
        selectionRange: rangeOf(model, symbol),
      })),
  });

  languages.registerDocumentFormattingEditProvider(LANGUAGE, {
    async provideDocumentFormattingEdits(model) {
      const formatter = await import('@wasm-fmt/clang-format/vite');
      await formatter.default();
      const text = formatter.format(model.getValue(), 'sketch.cpp', ARDUINO_STYLE);
      return [{ range: model.getFullModelRange(), text }];
    },
  });

  languages.registerDocumentSemanticTokensProvider(LANGUAGE, semanticColors(source));
}

const placeOf = (model: Model, { lineNumber, column }: Position): Place => ({
  file: fileOf(model.uri) || MAIN_FILE,
  line: lineNumber,
  column,
});
function rangeOf(model: Model, { start, name }: CodeSymbol) {
  return monaco.Range.fromPositions(
    model.getPositionAt(start),
    model.getPositionAt(start + name.length),
  );
}

/** The editor's own colors don't tell a function, a type or a constant from any other name. */
function semanticColors(
  source: () => Source | null,
): monaco.languages.DocumentSemanticTokensProvider {
  const tokenTypes = ['function', 'type', 'constant'];
  const KEYWORD =
    /^(?:if|for|while|switch|return|sizeof|catch|alignof|decltype|static_assert|void|int|bool|char|float|double|long|short|unsigned|signed|auto)$/;
  const TYPE = /^(?:\w+_t|String|byte|word|boolean|vector|string|array|map|function)$/;
  return {
    getLegend: () => ({ tokenTypes, tokenModifiers: [] }),
    releaseDocumentSemanticTokens: () => undefined,
    provideDocumentSemanticTokens(model) {
      const code = blankOut(model.getValue());
      const files = source()?.files ?? {};
      const classes = new Set(
        Object.values(files).flatMap(text =>
          symbolsOf(text)
            .filter(({ kind }) => kind === 'class')
            .map(({ name }) => name),
        ),
      );
      const colorOf = (name: string, next: string) => {
        if (KEYWORD.test(name)) return -1;
        if (classes.has(name) || (TYPE.test(name) && next !== '(')) return 1;
        if (next === '(') return 0;
        return /^(?:[A-Z][A-Z\d_]+|[AD]\d+)$/.test(name) ? 2 : -1;
      };
      const data: number[] = [];
      let last = { lineNumber: 1, column: 1 };
      for (const match of code.matchAll(/[A-Za-z_]\w*(?=(\s*)(\S?))/g)) {
        const color = colorOf(match[0], match[2]!);
        if (color < 0) continue;
        const at = model.getPositionAt(match.index);
        const lines = at.lineNumber - last.lineNumber;
        data.push(lines, at.column - (lines ? 1 : last.column), match[0].length, color, 0);
        last = at;
      }
      return { data: new Uint32Array(data) };
    },
  };
}
