import { defineConfig } from 'vitest/config';

// The port is fixed on purpose: the browser stores saved circuits per address,
// so a changing port would make them seem to disappear.
export default defineConfig({
  server: { host: 'localhost', port: 5183, strictPort: true },
  build: { chunkSizeWarningLimit: 1200 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
