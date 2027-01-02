// Writes licenses.txt: the licenses of all code from others that ends up in the app.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { dependencies } from '../package.json';

const LICENSE_FILE = /^(license.*|thirdpartynotices\.txt)$/i;
const LIBRARIES = 'src/code/libraries';
/** This one has its license in there. */
const README = 'README.txt';
const LINE = '='.repeat(80);

/** For packages that come without a license file. */
const NO_FILE: Record<string, string> = {
  '@yowasp/clang':
    'ISC License, by Catherine (whitequark). https://github.com/YoWASP/clang\nIt contains LLVM, Clang, LLD and wasi-libc. Their licenses are under @wasm-fmt/clang-format.',
};

async function licensesIn(folder: string): Promise<string> {
  const files = await readdir(folder);
  const found = files.filter(file => LICENSE_FILE.test(file) || file === README);
  const texts = await Promise.all(found.map(file => readFile(join(folder, file), 'utf8')));
  return texts.join('\n\n');
}

export function licenses(): Plugin {
  return {
    name: 'licenses',
    apply: 'build',
    async generateBundle() {
      const libraries = (await readdir(LIBRARIES)).filter(name => name.startsWith('Adafruit_'));
      const folders = [
        ...Object.keys(dependencies).map(name => [name, join('node_modules', name)] as const),
        ...libraries.map(name => [name, join(LIBRARIES, name)] as const),
      ];
      const entries = folders.map(async ([name, folder]) => {
        const text = await licensesIn(folder);
        const known = text || NO_FILE[name];
        if (!known)
          this.error(`${name} has no license file. Add what it says to build/licenses.ts.`);
        return `${LINE}\n${name}\n${LINE}\n\n${known}`;
      });
      const source = (await Promise.all(entries)).join('\n\n');
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source });
    },
  };
}
