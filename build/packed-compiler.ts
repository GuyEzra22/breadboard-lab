// The C++ compiler is over 100 MB. Packed, it is 20 MB, and the browser unpacks it on its own. For that,
// the server has to say that these files are packed: see vercel.json.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';
import type { Plugin } from 'vite';

const PACKED = /\.(wasm|tar)$/;
/** More makes it a little smaller, and takes three times as long. */
const QUALITY = 7;
const pack = promisify(brotliCompress);

export function packedCompiler(): Plugin {
  return {
    name: 'packed-compiler',
    apply: (_, { command, isPreview }) => command === 'build' || !!isPreview,
    async writeBundle({ dir }) {
      const assets = join(dir!, 'assets');
      const names = (await readdir(assets)).filter(name => PACKED.test(name));
      await Promise.all(
        names.map(async name => {
          const path = join(assets, name);
          const params = {
            [constants.BROTLI_PARAM_QUALITY]: QUALITY,
            [constants.BROTLI_PARAM_LGWIN]: constants.BROTLI_MAX_WINDOW_BITS,
          };
          await writeFile(path, await pack(await readFile(path), { params }));
        }),
      );
    },
    configurePreviewServer({ middlewares }) {
      middlewares.use(({ url = '' }, response, next) => {
        if (PACKED.test(url)) response.setHeader('Content-Encoding', 'br');
        next();
      });
    },
  };
}
