// Arduino's core and the libraries, one file at a time. Each is built with only what it needs itself, so
// it stays the same for all sketches.
import type { ControllerDef } from '../parts/types';
import { CORE_SOURCE, withLibraries, type Prepared } from './clang';
import { keyOf } from './key';
import { withItsOwn, type Library } from './library-files';
import type { ClangJob } from './run-clang';

/** Libraries are read together with this, so that the compiler doesn't read it again for each file. */
const LIBRARY_PREAMBLE = '#include <Arduino.h>\n';

export function addedSources(
  libraries: Library[],
  controller: ControllerDef,
): [source: string, needs: Prepared][] {
  const inLibraries = libraries.flatMap(library => {
    const needs = withLibraries(withItsOwn(library), controller);
    const sources = Object.keys(library.files).filter(file => /\.cp*$/.test(file));
    return sources.map((file): [string, Prepared] => [`libraries/${library.name}/${file}`, needs]);
  });
  return [[CORE_SOURCE, withLibraries([], controller)], ...inLibraries];
}

export const objectJob = (source: string, { files, args }: Prepared): ClangJob => ({
  files,
  args: [...args, '-c', source],
  output: 'library.o',
  preamble: source.endsWith('.cpp') && source !== CORE_SOURCE ? LIBRARY_PREAMBLE : undefined,
});

export const objectKey = (source: string, { files, args }: Prepared) =>
  keyOf([source, files, args]);

/** Where the app finds it when it was built ahead of time. */
export const prebuiltPath = (key: string) => key.replace('/program/', '/prebuilt/') + '.o';
