// The person's code, and how it is prepared for the compiler.
import type { ControllerDef } from '../parts/types';

/** Files by name. The main one is always there. */
export type Files = Record<string, string>;
export const MAIN_FILE = 'sketch.ino';

/** The code of one controller. */
export interface Sketch {
  files: Files;
  /** What was last uploaded. The board keeps running this while the person writes on. */
  uploaded?: Files;
}

export const NEW_SKETCH: Files = {
  [MAIN_FILE]: `void setup() {
  // put your setup code here, to run once:

}

void loop() {
  // put your main code here, to run repeatedly:

}
`,
};

const MAX_FILES = 50;
const MAX_FILE_LENGTH = 500_000;
const FILE_NAME = /^[A-Za-z_][\w-]{0,40}\.(?:h|cpp)$/;

/** Says what is wrong with the name for a new file, or null when it's fine. */
export function fileNameProblem(name: string, files: Files): string | null {
  if (!FILE_NAME.test(name)) return 'Use letters and numbers, and end with .h or .cpp.';
  const isTaken = (other: string) => other.toLowerCase() === name.toLowerCase();
  if (Object.keys(files).some(isTaken)) return 'There is already a file with this name.';
  if (['Arduino.h', 'pins_arduino.h'].some(isTaken)) return 'Arduino uses this name itself.';
  return null;
}
/** The main file first, then the others by name. */
export const fileNames = (files: Files) => [
  MAIN_FILE,
  ...Object.keys(files)
    .filter(name => name !== MAIN_FILE)
    .sort(),
];
export const isSameCode = (a: Files, b: Files) => {
  const names = fileNames(a);
  return names.join() === fileNames(b).join() && names.every(name => a[name] === b[name]);
};

/** Checks code from outside, like from an imported circuit. Returns null when it can't be used. */
export function readSketch(raw: unknown): Sketch | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { files, uploaded } = raw as Record<string, unknown>;
  const checked = readFiles(files);
  if (!checked) return null;
  const checkedUpload = readFiles(uploaded);
  return { files: checked, ...(checkedUpload && { uploaded: checkedUpload }) };
}
function readFiles(raw: unknown): Files | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const files: Files = {};
  for (const [name, text] of Object.entries(raw).slice(0, MAX_FILES)) {
    const isNameFine = name === MAIN_FILE || !fileNameProblem(name, files);
    if (isNameFine && typeof text === 'string' && text.length <= MAX_FILE_LENGTH)
      files[name] = text;
  }
  return MAIN_FILE in files ? files : null;
}

/** The board's own header, with the names of its pins. */
export function pinsHeader({ gpio, led, pinNames }: ControllerDef): string {
  const constant = ([name, number]: [string, number]) =>
    `static const uint8_t ${name} = ${number};`;
  return [
    '#pragma once',
    '#include <stdint.h>',
    constant(['LED_BUILTIN', led.gpio]),
    '#define BUILTIN_LED LED_BUILTIN',
    '#define LED_BUILTIN LED_BUILTIN',
    ...[...Object.entries(pinNames), ...Object.entries(gpio)].map(constant),
  ].join('\n');
}

/** The sketch as the compiler gets it. */
export const SKETCH_CPP = 'sketch.ino.cpp';

const INCLUDE = /^[ \t]*#[ \t]*include[ \t]*[<"]([\w./-]+)[>"]/gm;
/** The names of the files that this code asks for. */
export const includesOf = (code: string) => [...code.matchAll(INCLUDE)].map(match => match[1]!);

/** What the compiler has to read, by name. */
export function sourceFiles(files: Files): Files {
  const { [MAIN_FILE]: main, ...others } = files;
  return { ...others, [SKETCH_CPP]: toCpp(main!).text };
}
export const cppFiles = (files: Files) =>
  Object.keys(sourceFiles(files)).filter(name => name.endsWith('.cpp'));

/** Where the compiler says it is when a line of the added functions is wrong. */
export const ADDED_FUNCTIONS = 'core/functions';

/** Finds a place in the person's file back in the file that the compiler gets. */
export function placeInCpp<T extends { file: string; line: number }>(files: Files, place: T): T {
  if (place.file !== MAIN_FILE) return place;
  return { ...place, file: SKETCH_CPP, line: toCpp(files[MAIN_FILE]!).lineOf(place.line) };
}

/**
 * Turns a sketch into real C++, the way the Arduino editor does. It adds the Arduino header, and tells
 * the compiler about every function up front, so that code can use one that comes further down.
 */
export function toCpp(sketch: string): {
  text: string;
  lineOf(line: number): number;
  /** Where the function is that a line of the added functions is about. */
  functionAt(addedLine: number): { line: number; column: number } | undefined;
} {
  const lines = sketch.split('\n');
  const functions = topLevelFunctions(blankOut(sketch));
  const intro = ['#include <Arduino.h>', `#line 1 "${MAIN_FILE}"`];
  if (!functions[0])
    return {
      text: [...intro, ...lines].join('\n'),
      lineOf: line => line + intro.length,
      functionAt: () => undefined,
    };

  const openAt = openConditions(sketch);
  const linesBefore =
    lineAt(sketch, openAt(functions[0].start)[0]?.start ?? functions[0].start) - 1;
  // A function that is only there under a condition is also announced only then.
  const announced = functions.flatMap(({ signature, start }) => {
    const conditions = openAt(start);
    const lines = [...conditions.flatMap(({ lines }) => lines), `${signature};`];
    return [...lines, ...conditions.map(() => '#endif')].map(text => ({ text, start }));
  });
  const added = [
    `#line 1 "${ADDED_FUNCTIONS}"`,
    ...announced.map(({ text }) => text),
    `#line ${linesBefore + 1} "${MAIN_FILE}"`,
  ];
  return {
    text: [...intro, ...lines.slice(0, linesBefore), ...added, ...lines.slice(linesBefore)].join(
      '\n',
    ),
    lineOf: line => line + intro.length + (line > linesBefore ? added.length : 0),
    functionAt(addedLine) {
      const start = announced[addedLine - 1]?.start;
      if (start === undefined) return undefined;
      return { line: lineAt(sketch, start), column: start - sketch.lastIndexOf('\n', start - 1) };
    },
  };
}
const lineAt = (text: string, offset: number) => text.slice(0, offset).split('\n').length;

interface Condition {
  start: number;
  /** The #if, and the #elif and #else lines that came after it so far. */
  lines: string[];
}
/** Finds the #if blocks that a place in the code is in, the outermost first. */
function openConditions(code: string): (offset: number) => Condition[] {
  const DIRECTIVE = /^[ \t]*#[ \t]*(if|el|endif)(?:\\\n|[^\n])*/gm;
  const found = [...withoutTexts(code).matchAll(DIRECTIVE)];
  return offset => {
    const open: Condition[] = [];
    for (const { index, 0: line, 1: kind } of found) {
      if (index > offset) break;
      // On one line, so that the added lines can be counted.
      const text = line.replace(/\\\n/g, ' ');
      if (kind === 'if') open.push({ start: index, lines: [text] });
      else if (kind === 'el') open.at(-1)?.lines.push(text);
      else open.pop();
    }
    return open;
  };
}

/** Replaces comments, texts and # lines by spaces, so that every place stays where it was. */
export const blankOut = (code: string) => blank(code, () => true);
/** The same, but # lines stay. */
const withoutTexts = (code: string) => blank(code, text => !/^[ \t]*#/.test(text));

function blank(code: string, isSkipped: (text: string) => boolean): string {
  const skipped =
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|R"\(([\s\S]*?)\)"|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|^[ \t]*#(?:\\\n|[^\n])*/gm;
  return code.replace(skipped, text => (isSkipped(text) ? text.replace(/[^\n]/g, ' ') : text));
}

const FUNCTION =
  /(?:^|[;}\n])\s*((?:[A-Za-z_][\w:]*(?:<[^;{}()]*>)?[\s*&]+)+[A-Za-z_]\w*\s*\([^(){};=]*\))\s*$/;
const NOT_A_FUNCTION = /^(?:template|struct|class|enum|union|namespace|else|return|typedef)\b/;

export function topLevelFunctions(code: string): { signature: string; start: number }[] {
  const functions: { signature: string; start: number }[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < code.length; i++) {
    if (code[i] === '{') {
      if (depth === 0) {
        const head = code.slice(from, i);
        const signature = FUNCTION.exec(head)?.[1];
        const isTemplate = /\btemplate\s*<[^;{}]*$/.test(head);
        if (signature && !isTemplate && !NOT_A_FUNCTION.test(signature)) {
          const start = from + head.lastIndexOf(signature);
          functions.push({ signature: signature.replace(/\s+/g, ' '), start });
        }
      }
      depth++;
    } else if (code[i] === '}') {
      depth = Math.max(0, depth - 1);
      if (depth === 0) from = i + 1;
    } else if (code[i] === ';' && depth === 0) from = i + 1;
  }
  return functions;
}
