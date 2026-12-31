// Asks the compiler about code that is still being written: mistakes, completions and parameters.
import type { ControllerDef } from '../parts/types';
import { allFiles, clang, FILE_ARGS, LANGUAGE_ARGS } from './clang';
import { readFailure, readProblems, toBytes, type Problem } from './problems';
import { cppFiles, MAIN_FILE, placeInCpp, SKETCH_CPP, type Files } from './sketch';

export interface Place {
  file: string;
  line: number;
  column: number;
}
export interface Completion {
  name: string;
  /** What comes after the name, like "(uint8_t pin, uint8_t mode)". */
  parameters: string;
  /** Its type, or what it gives back. */
  type: string;
  isFunction: boolean;
}
export interface Signature {
  label: string;
  parameters: string[];
}

const ARGS = [...LANGUAGE_ARGS, ...FILE_ARGS, '-fsyntax-only'];
const INCLUDE = /^[ \t]*#[ \t]*include[ \t]*([<"])([\w./-]+)[>"]/gm;

/** The library headers that a file gets, also through the person's own headers. */
function libraryHeaders(files: Files, file: string, seen = new Set<string>()): Set<string> {
  const headers = new Set<string>();
  if (seen.has(file)) return headers;
  seen.add(file);
  for (const [, , name] of (files[file] ?? '').matchAll(INCLUDE)) {
    if (!Object.hasOwn(files, name!)) headers.add(name!);
    else for (const header of libraryHeaders(files, name!, seen)) headers.add(header);
  }
  return headers;
}
/**
 * Reading these takes long, so the compiler does it once and keeps the result. It holds only what the
 * file includes itself: anything more would hide that an #include is missing.
 */
function preambleOf(files: Files, file: string): string | undefined {
  const headers = libraryHeaders(files, file === SKETCH_CPP ? MAIN_FILE : file);
  const isSketchOrHeader = file === SKETCH_CPP || file.endsWith('.h');
  if (!isSketchOrHeader && !headers.has('Arduino.h')) return undefined;
  headers.delete('Arduino.h');
  return ['Arduino.h', ...[...headers].sort()].map(name => `#include <${name}>\n`).join('');
}

export async function findProblems(files: Files, controller: ControllerDef): Promise<Problem[]> {
  const groups = new Map<string | undefined, string[]>();
  for (const file of cppFiles(files)) {
    const preamble = preambleOf(files, file);
    groups.set(preamble, [...(groups.get(preamble) ?? []), file]);
  }
  const args = [...ARGS, '-Wall', '-fdiagnostics-print-source-range-info'];
  const all = allFiles(files, controller);
  const results = await Promise.all(
    [...groups].map(([preamble, names]) =>
      clang({ files: all, args: [...args, ...names], preamble }),
    ),
  );
  const messages = results.map(result => result.messages).join('\n');
  return results.every(({ isOk }) => isOk)
    ? readProblems(messages, files)
    : readFailure(messages, files);
}

async function ask(files: Files, controller: ControllerDef, place: Place): Promise<string> {
  const text = files[place.file]?.split('\n')[place.line - 1] ?? '';
  const { file, line } = placeInCpp(files, place);
  const { answer } = await clang({
    files: allFiles(files, controller),
    args: [
      ...ARGS,
      '-Xclang',
      `-code-completion-at=${file}:${line}:${toBytes(text, place.column)}`,
      '-Xclang',
      '-code-completion-macros',
      file,
    ],
    preamble: preambleOf(files, file),
  });
  return answer;
}

export const complete = async (files: Files, controller: ControllerDef, place: Place) =>
  readCompletions(await ask(files, controller, place));
export const signatures = async (files: Files, controller: ControllerDef, place: Place) =>
  readSignatures(await ask(files, controller, place));

/** Clang marks parameters as <#int x#>, optional ones as {#, int y#}, and the type as [#int#]. */
const plain = (text: string) => text.replace(/<#|#>|\{#|#\}|\[#|#\]/g, '');

export function readCompletions(answer: string): Completion[] {
  const found = new Map<string, Completion>();
  for (const [, name, rest = ''] of answer.matchAll(/^COMPLETION: ([\w~]+)(?: : (.*))?$/gm)) {
    if (name === 'Pattern' || name!.startsWith('~') || found.has(name!)) continue;
    const [, type = '', text = ''] = /^(?:\[#(.*?)#\])?(.*)$/.exec(rest)!;
    const after = text.slice(text.indexOf(name!) + name!.length);
    // "Lamp::" is how Clang offers the class itself among its members.
    if (after === '::') continue;
    const isFunction = after.startsWith('(');
    found.set(name!, { name: name!, parameters: plain(after), type: plain(type), isFunction });
  }
  return [...found.values()];
}

export function readSignatures(answer: string): Signature[] {
  const labels = [...answer.matchAll(/^OVERLOAD: (?:\[#(.*?)#\])?(.*)$/gm)];
  return labels.map(([, type = '', text]) => {
    const call = plain(text!);
    const inside = call.slice(call.indexOf('(') + 1, call.lastIndexOf(')'));
    return { label: `${type} ${call}`.trim(), parameters: splitParameters(inside) };
  });
}

/** Splits at commas, but not at those inside < > or ( ). */
function splitParameters(text: string): string[] {
  const parts = [''];
  let depth = 0;
  for (const char of text) {
    if ('<('.includes(char)) depth++;
    if ('>)'.includes(char)) depth--;
    if (char === ',' && depth === 0) parts.push('');
    else parts[parts.length - 1] += char;
  }
  return parts.map(part => part.trim()).filter(Boolean);
}
