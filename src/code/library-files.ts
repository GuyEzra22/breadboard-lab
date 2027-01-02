// The libraries that a sketch can include. To add one, put its folder in ./libraries.
import { includesOf, type Files } from './sketch';

export interface Library {
  name: string;
  /** By path, from the folder where the compiler looks for its headers. */
  files: Files;
}

const sources = import.meta.glob<string>('./libraries/**/*.{h,c,cpp}', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const libraries = new Map<string, Library>();
/** By the name of a header: the library that has it. */
const owners = new Map<string, Library>();
for (const [path, text] of Object.entries(sources)) {
  // As in Arduino: when a library has a folder src, only what is in there counts.
  const [, name = '', file = ''] = /^\.\/libraries\/([^/]+)\/(?:src\/)?(.+)$/.exec(path)!;
  const library = libraries.get(name) ?? { name, files: {} };
  library.files[file] = text;
  libraries.set(name, library);
  if (file.endsWith('.h')) owners.set(file, library);
}

/** The headers that most sketches include themselves. */
export const LIBRARY_HEADERS = [...libraries.keys()].map(name => `${name}.h`);

/** The libraries that these files include, and those that the libraries include themselves. */
export function librariesFor(files: Files): Library[] {
  const found = new Set<Library>();
  const look = (code: string) => {
    for (const name of includesOf(code)) {
      const library = Object.hasOwn(files, name) ? undefined : owners.get(name);
      if (!library || found.has(library)) continue;
      found.add(library);
      Object.values(library.files).forEach(look);
    }
  };
  Object.values(files).forEach(look);
  return [...found].sort((a, b) => a.name.localeCompare(b.name));
}
export const allLibraries = () => [...libraries.values()];

/** A library, together with those that it includes itself. */
export const withItsOwn = (library: Library): Library[] => [
  ...new Set([library, ...librariesFor(library.files)]),
];
