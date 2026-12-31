// Reads what the compiler says about the code.
import { ADDED_FUNCTIONS, MAIN_FILE, toCpp, type Files } from './sketch';

export interface Problem {
  level: 'error' | 'warning';
  /** Missing when the problem isn't in one place. */
  at?: { file: string; line: number; column: number; endColumn?: number };
  text: string;
  /** The same in simple words, for the most common ones. */
  hint?: string;
}

const PLACE = String.raw`^(?:\./)?([\w-]+\.\w+|${ADDED_FUNCTIONS}):(\d+):(\d+)`;
/** The marked part of the code. Its lines count the lines the app added, so only its columns are of use. */
const RANGE = String.raw`(?::(?:\{(\d+):(\d+)-(\d+):(\d+)\})+)?`;
const MESSAGE = new RegExp(`${PLACE}${RANGE}: (?:fatal )?(error|warning): (.*)$`, 'gm');
const MISSING = /undefined symbol: (.+)/g;
const NOT_YET = /^'.*' is unavailable: /;

const HINTS: [pattern: RegExp, hint: string | ((name: string) => string)][] = [
  [/^expected ';'/, 'Add a ; here.'],
  [/^expected '\}'/, 'A { was opened and never closed. Add the missing }.'],
  [/^extraneous closing brace/, 'There is one } too many.'],
  [/^expected '\)'/, 'Add the missing ).'],
  [
    /^use of undeclared identifier '(.+?)'$/,
    name => `C++ doesn’t know the name “${name}”. Check the spelling, or create it first.`,
  ],
  [
    /^unknown type name 'String'/,
    'The app doesn’t have Arduino’s String yet. Add #include <string> at the top and use std::string.',
  ],
  [/did you mean '(.+?)'/, name => `Did you mean ${name}? Capital letters count too.`],
  [/^too few arguments/, 'This function needs more values between ( and ).'],
  [/^too many arguments/, 'This function takes fewer values between ( and ).'],
  [/^no matching function/, 'The values between ( and ) don’t fit this function.'],
  [/file not found/, 'This file isn’t in your sketch, and the app doesn’t have it as a library.'],
  [/^unused variable '(.+?)'/, name => `Nothing uses “${name}”. You can delete it.`],
  [/using the result of an assignment/, 'One = stores a value. To compare, use ==.'],
];

function hintFor(text: string): string | undefined {
  for (const [pattern, hint] of HINTS) {
    const match = pattern.exec(text);
    if (match) return typeof hint === 'string' ? hint : hint(match[1]!);
  }
  return undefined;
}

/** The compiler counts bytes, and a letter like é has more than one. The editor counts letters. */
export function toBytes(line: string, column: number): number {
  return new TextEncoder().encode(line.slice(0, column - 1)).length + 1;
}
function fromBytes(line: string, column: number): number {
  const bytes = new TextEncoder().encode(line).slice(0, column - 1);
  // What comes after the end of the line, if anything, is one byte each.
  return new TextDecoder().decode(bytes).length + Math.max(0, column - 1 - bytes.length) + 1;
}

export function readProblems(messages: string, files: Files = {}): Problem[] {
  const found = new Map<string, Problem>();
  const inAddedFunctions: Problem[] = [];
  const keyOf = ({ at, text }: Problem) => `${at!.file}:${at!.line}:${text}`;
  const linesOf = Object.fromEntries(
    Object.entries(files).map(([name, text]) => [name, text.split('\n')]),
  );
  for (const match of messages.matchAll(MESSAGE)) {
    const [, file, line, column, firstLine, , lastLine, endColumn, level, rawText] = match;
    // For a call from Arduino.h that isn't simulated yet, its own text says it all.
    const text = rawText!.replace(NOT_YET, '').replace(/ \[-W.*\]$/, '');
    const isOneLine = !!endColumn && firstLine === lastLine && Number(endColumn) > Number(column);
    if (file === ADDED_FUNCTIONS) {
      const at = toCpp(files[MAIN_FILE] ?? '').functionAt(Number(line));
      if (at && level === 'error')
        inAddedFunctions.push({
          level,
          at: { file: MAIN_FILE, ...at },
          text,
          hint: 'Arduino reads the first line of every function before the rest of the sketch. Move what this one uses, like a struct, above your first function.',
        });
      continue;
    }
    const code = linesOf[file!]?.[Number(line) - 1] ?? '';
    const at = {
      file: file!,
      line: Number(line),
      column: fromBytes(code, Number(column)),
      ...(isOneLine && { endColumn: fromBytes(code, Number(endColumn)) }),
    };
    const problem = { level: level as Problem['level'], at, text, hint: hintFor(text) };
    if (!found.has(keyOf(problem))) found.set(keyOf(problem), problem);
  }
  // Most mistakes in the first line of a function are found in the function itself too.
  for (const problem of inAddedFunctions)
    if (!found.has(keyOf(problem))) found.set(keyOf(problem), problem);
  return [...found.values()];
}

/** Why the program couldn't be built. There is always at least one reason. */
export function readFailure(messages: string, files?: Files): Problem[] {
  const problems = readProblems(messages, files);
  if (problems.some(({ level }) => level === 'error')) return problems;
  const missing = new Set([...messages.matchAll(MISSING)].map(match => match[1]!.trim()));
  if (missing.size) return [...problems, ...[...missing].map(missingFunction)];
  return [...problems, { level: 'error', text: messages.trim().slice(0, 600) }];
}

function missingFunction(name: string): Problem {
  if (/^(setup|loop)\(\)$/.test(name))
    return {
      level: 'error',
      text: `Your sketch has no ${name}. Every sketch needs both setup() and loop().`,
    };
  return {
    level: 'error',
    text: `undefined reference to ${name}`,
    hint: 'It was announced, but its code is missing.',
  };
}
