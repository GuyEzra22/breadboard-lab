// Turns a sketch into a program that the app can run.
import type { Tree } from '@yowasp/clang';
import type { ControllerDef } from '../parts/types';
import { clang, prepare, type Prepared } from './clang';
import { keyOf } from './key';
import { readFailure, type Problem } from './problems';
import type { ClangResult } from './run-clang';
import { cppFiles, type Files } from './sketch';

type Compiled = { program: WebAssembly.Module } | { problems: Problem[] };

const STORE = 'bbl-programs';
const OUTPUT = 'program.wasm';
/** After this many, the oldest ones go. */
const MOST_KEPT = 60;

export async function compile(files: Files, controller: ControllerDef): Promise<Compiled> {
  const prepared = await prepare(files, controller);
  const key = await keyOf([prepared.files, prepared.args]);
  const known = await stored(key);
  if (known) return { program: await WebAssembly.compile(known) };

  // These bring the big texts of the libraries along.
  const [{ librariesFor }, { addedSources }] = await Promise.all([
    import('./library-files'),
    import('./objects'),
  ]);
  const objects: Tree = {};
  for (const [source, needs] of addedSources(librariesFor(files), controller)) {
    const { made, messages } = await objectOf(source, needs);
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

/** Arduino's own functions and the libraries never change, so each of them is compiled only once. */
async function objectOf(
  source: string,
  needs: Prepared,
): Promise<Pick<ClangResult, 'made' | 'messages'>> {
  const { objectJob, objectKey, prebuiltPath } = await import('./objects');
  const key = await objectKey(source, needs);
  const known = (await stored(key)) ?? (await prebuilt(prebuiltPath(key)));
  if (known) return { made: known, messages: '' };
  const result = await clang(objectJob(source, needs));
  if (result.made) await keep(key, new Uint8Array(result.made));
  return result;
}
/** One that was built together with the app. */
async function prebuilt(path: string) {
  if (!import.meta.env.PROD) return undefined;
  const response = await fetch(path).catch(() => undefined);
  if (!response?.ok) return undefined;
  const bytes = new Uint8Array(await response.arrayBuffer());
  return WebAssembly.validate(bytes) ? bytes : undefined;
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
    const store = await caches.open(STORE);
    await store.put(key, new Response(bytes));
    const keys = await store.keys();
    await Promise.all(keys.slice(0, -MOST_KEPT).map(old => store.delete(old)));
  } catch {
    // It's only slower next time.
  }
}
