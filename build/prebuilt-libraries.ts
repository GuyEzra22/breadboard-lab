// Arduino's core and the libraries are the same for everyone, and building them takes half a minute. So
// that happens here, once, and not in each browser.
import { createServer, type Plugin } from 'vite';

export function prebuiltLibraries(): Plugin {
  return {
    name: 'prebuilt-libraries',
    apply: 'build',
    async generateBundle() {
      // The files are found with import.meta.glob, and only Vite knows that.
      const server = await createServer({
        configFile: false,
        appType: 'custom',
        logLevel: 'error',
        server: { middlewareMode: true, ws: false },
        optimizeDeps: { noDiscovery: true },
      });
      try {
        const { prebuild } = (await server.ssrLoadModule(
          '/src/code/prebuild.ts',
        )) as typeof import('../src/code/prebuild');
        for (const [fileName, source] of await prebuild())
          this.emitFile({ type: 'asset', fileName, source });
      } finally {
        await server.close();
      }
    },
  };
}
