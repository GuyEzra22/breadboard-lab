// Turns a sketch into a program that the app can run.
import type { Tree } from '@yowasp/clang';
import type { ControllerDef } from '../parts/types';
import { clang, CORE_SOURCE, prepare, type Prepared } from './clang';
import type { ClangResult } from './compiler.worker';
import { readFailure, type Problem } from './problems';
import { cppFiles, type Files } from './sketch';

export type Compiled = { program: WebAssembly.Module } | { problems: Problem[] };

const STORE = 'bbl-programs';
const OUTPUT = 'program.wasm';
/** Libraries are read together with this, so that the compiler doesn't read it again for each file. */
const LIBRARY_PREAMBLE = '#include <Arduino.h>\n';

export async function compile(files: Files, controller: ControllerDef): Promise<Compiled> {
  const prepared = await prepare(files, controller);
  const key = await keyOf([prepared.files, prepared.args]);
  const known = await stored(key);
  if (known) return { program: await WebAssembly.compile(known) };

  const objects: Tree = {};
  for (const source of [CORE_SOURCE, ...librarySources(prepared)]) {
    const { made, messages } = await objectOf(source, prepared);
    if (!made) return { problems: readFailure(messages) };
    objects[`${source.replaceAll('/', '-')}.o`] = made;
  }
  const { made, messages } = await clang({
    files: { ...prepared.files, ...objects },
    args: [
      ...prepared.args,
      '-mexec-model=reactor',
      '-fdiagnostics-print-source-range-info',
      ...cppFiles(files),
      ...Object.keys(objects),
    ],
    output: OUTPUT,
  });
  if (!made) return { problems: readFailure(messages, files) };
  const wasm = new Uint8Array(made);
  await keep(key, wasm);
  return { program: await WebAssembly.compile(wasm) };
}

const librarySources = ({ libraries }: Prepared) =>
  libraries.flatMap(({ name, files }) =>
    Object.keys(files)
      .filter(file => /\.cp*$/.test(file))
      .map(file => `libraries/${name}/${file}`),
  );

/** Arduino's own functions and the libraries never change, so each of them is compiled only once. */
async function objectOf(
  source: string,
  { files, args }: Prepared,
): Promise<Pick<ClangResult, 'made' | 'messages'>> {
  const { core, libraries } = files;
  const key = await keyOf([source, core, libraries, args]);
  const known = await stored(key);
  if (known) return { made: known, messages: '' };
  const result = await clang({
    files: { core: core!, libraries: libraries! },
    args: [...args, '-c', source],
    output: 'library.o',
    preamble: source.endsWith('.cpp') && source !== CORE_SOURCE ? LIBRARY_PREAMBLE : undefined,
  });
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
