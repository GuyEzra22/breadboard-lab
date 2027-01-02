// The way to the compiler, and what every call to it has in common.
import type { Tree } from '@yowasp/clang';
import type { ControllerDef } from '../parts/types';
import type { ClangJob, ClangResult } from './compiler.worker';
import type { Library } from './library-files';
import header from './core/Arduino.h?raw';
import core from './core/arduino.cpp?raw';
import pgmspace from './core/pgmspace.h?raw';
import print from './core/Print.h?raw';
import stream from './core/Stream.h?raw';
import wiring from './core/wiring_private.h?raw';
import { pinsHeader, sourceFiles, type Files } from './sketch';

export const ARDUINO_HEADER = header;
export const CORE_SOURCE = 'core/arduino.cpp';
/** As in Espressif's core: this C++ version, and a plain char that is never negative. */
const LANGUAGE_ARGS = ['-std=gnu++2b', '-funsigned-char', '-O1', '-fno-exceptions'];
const FILE_ARGS = ['-Icore', '-I.', '-fno-caret-diagnostics', '-fno-color-diagnostics'];
/** What Arduino IDE 2 says about itself. Libraries ask for it. */
const ARDUINO_VERSION = 'ARDUINO=10607';

let worker: Worker | null = null;
let jobs = 0;
const waiting = new Map<number, (result: ClangResult) => void>();

export function clang(job: ClangJob): Promise<ClangResult> {
  if (!worker) {
    worker = new Worker(new URL('./compiler.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<ClangResult & { number: number }>) => {
      waiting.get(data.number)?.(data);
      waiting.delete(data.number);
    };
    worker.onerror = () => {
      const messages = 'The compiler could not start. Reload the page and try again.';
      for (const answer of waiting.values()) answer({ isOk: false, messages, answer: '' });
      waiting.clear();
      worker = null;
    };
  }
  const number = ++jobs;
  worker.postMessage({ number, ...job });
  return new Promise(resolve => waiting.set(number, resolve));
}

export interface Prepared {
  files: Tree;
  args: string[];
}
/** Files that are in folders, the way the compiler wants them. */
function treeOf(files: Files): Tree {
  const tree: Tree = {};
  for (const [path, text] of Object.entries(files)) {
    const folders = path.split('/');
    const name = folders.pop()!;
    let folder = tree;
    for (const next of folders) folder = (folder[next] ??= {}) as Tree;
    folder[name] = text;
  }
  return tree;
}

/** The person's files, together with what the app adds to them. */
export async function prepare(files: Files, controller: ControllerDef): Promise<Prepared> {
  // Their texts are big, and only needed once there is code.
  const { librariesFor } = await import('./library-files');
  const added = withLibraries(librariesFor(files), controller);
  return { ...added, files: { ...sourceFiles(files), ...added.files } };
}

/** What the app adds to every call to the compiler. */
export function withLibraries(libraries: Library[], controller: ControllerDef): Prepared {
  return {
    files: {
      core: {
        'Arduino.h': header,
        'Print.h': print,
        'Stream.h': stream,
        'pgmspace.h': pgmspace,
        'wiring_private.h': wiring,
        'pins_arduino.h': pinsHeader(controller),
        'arduino.cpp': core,
      },
      libraries: Object.fromEntries(libraries.map(({ name, files }) => [name, treeOf(files)])),
    },
    args: [
      ...LANGUAGE_ARGS,
      ...FILE_ARGS,
      ...[ARDUINO_VERSION, ...controller.defines].map(define => `-D${define}`),
      ...libraries.map(({ name }) => `-Ilibraries/${name}`),
    ],
  };
}
