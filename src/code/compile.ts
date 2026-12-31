// Turns a sketch into a program that the app can run.
import type { Tree } from '@yowasp/clang';
import type { ControllerDef } from '../parts/types';
import { allFiles, clang, CORE_SOURCE, FILE_ARGS, LANGUAGE_ARGS } from './clang';
import type { ClangResult } from './compiler.worker';
import { readFailure, type Problem } from './problems';
import { cppFiles, type Files } from './sketch';

export type Compiled = { program: WebAssembly.Module } | { problems: Problem[] };

const STORE = 'bbl-programs';
const OUTPUT = 'program.wasm';
const CORE_OBJECT = 'arduino.o';
const OPTIONS = [...LANGUAGE_ARGS, ...FILE_ARGS];

export async function compile(files: Files, controller: ControllerDef): Promise<Compiled> {
  const sources = allFiles(files, controller);
  const args = [
    ...OPTIONS,
    '-mexec-model=reactor',
    '-fdiagnostics-print-source-range-info',
    ...cppFiles(files),
    CORE_OBJECT,
  ];
  const key = await keyOf([sources, args]);
  const known = await stored(key);
  if (known) return { program: await WebAssembly.compile(known) };

  const core = await coreObject(sources);
  if (!core.made) return { problems: readFailure(core.messages) };
  const { made, messages } = await clang({
    files: { ...sources, [CORE_OBJECT]: core.made },
    args,
    output: OUTPUT,
  });
  if (!made) return { problems: readFailure(messages, files) };
  const wasm = new Uint8Array(made);
  await keep(key, wasm);
  return { program: await WebAssembly.compile(wasm) };
}

/** Arduino's own functions. They take the longest to compile and never change, so it's done only once. */
async function coreObject({ core }: Tree): Promise<Pick<ClangResult, 'made' | 'messages'>> {
  const args = [...OPTIONS, '-c', CORE_SOURCE];
  const key = await keyOf([core, args]);
  const known = await stored(key);
  if (known) return { made: known, messages: '' };
  const result = await clang({ files: { core: core! }, args, output: CORE_OBJECT });
  if (result.made) await keep(key, new Uint8Array(result.made));
  return result;
}

/** What was compiled is kept, so a board starts at once when its circuit is opened again. */
async function stored(key: string): Promise<Uint8Array<ArrayBuffer> | undefined> {
  try {
    const found = await (await caches.open(STORE)).match(key);
    const bytes = found && new Uint8Array(await found.arrayBuffer());
    // A damaged one is built again.
    return bytes && WebAssembly.validate(bytes) ? bytes : undefined;
  } catch {
    // The browser keeps nothing, so it's built again.
    return undefined;
  }
}
async function keep(key: string, bytes: Uint8Array<ArrayBuffer>) {
  try {
    await (await caches.open(STORE)).put(key, new Response(bytes));
  } catch {
    // It's only slower next time.
  }
}
async function keyOf(source: unknown) {
  const text = JSON.stringify(source);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const hex = [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `/program/${hex}`;
}
