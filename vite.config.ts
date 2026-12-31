import { defineConfig } from 'vitest/config';

// Browsers only let a program and the app share memory when the page is closed off from other sites.
const headers = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

// The port is fixed on purpose: the browser stores saved circuits per address,
// so a changing port would make them seem to disappear.
export default defineConfig({
  server: { host: 'localhost', port: 5183, strictPort: true, headers },
  preview: { headers },
  // Vite would lose the big files that the compiler loads next to itself.
  optimizeDeps: {
    exclude: ['@yowasp/clang', '@wasm-fmt/clang-format'],
    // Found up front, or the page would load again the first time someone opens the code.
    include: [
      'monaco-editor/editor/editor.api.js',
      'monaco-editor/features/register.all.js',
      'monaco-editor/editor/contrib/semanticTokens/browser/documentSemanticTokens.js',
      'monaco-editor/languages/definitions/cpp/register.js',
    ],
  },
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 1200 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
