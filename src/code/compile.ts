// Turns a sketch into a program that the app can run.
import type { ControllerDef } from '../parts/types';
import { allFiles, clang, CORE_SOURCE, FILE_ARGS, LANGUAGE_ARGS } from './clang';
import { readFailure, type Problem } from './problems';
import { cppFiles, type Files } from './sketch';

export type Compiled = { program: WebAssembly.Module } | { problems: Problem[] };

const STORE = 'bbl-programs';
const OUTPUT = 'program.wasm';

export async function compile(files: Files, controller: ControllerDef): Promise<Compiled> {
  const sources = allFiles(files, controller);
  const args = [
    ...LANGUAGE_ARGS,
    ...FILE_ARGS,
    '-mexec-model=reactor',
    '-fdiagnostics-print-source-range-info',
    ...cppFiles(files),
    CORE_SOURCE,
  ];
  const key = await keyOf(JSON.stringify([sources, args]));
  const known = await stored(key);
  if (known) return { program: known };

  const { made, messages } = await clang({ files: sources, args, output: OUTPUT });
  if (!made) return { problems: readFailure(messages, files) };
  const wasm = new Uint8Array(made);
  await keep(key, wasm);
  return { program: await WebAssembly.compile(wasm) };
}

/** Compiled programs are kept, so a board starts at once when its circuit is opened again. */
async function stored(key: string) {
  try {
    const found = await (await caches.open(STORE)).match(key);
    return found && (await WebAssembly.compile(await found.arrayBuffer()));
  } catch {
    // Damaged, or the browser keeps nothing: it's built again.
    return undefined;
  }
}
async function keep(key: string, wasm: Uint8Array<ArrayBuffer>) {
  try {
    await (await caches.open(STORE)).put(key, new Response(wasm));
  } catch {
    // It's only slower next time.
  }
}
async function keyOf(text: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const hex = [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return `/program/${hex}`;
}
