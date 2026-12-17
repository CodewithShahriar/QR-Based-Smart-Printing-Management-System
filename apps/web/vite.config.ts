import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    // The shared workspace is compiled as CommonJS for the API. Load its
    // TypeScript source in Vite so browser builds can consume named exports.
    alias: {
      '@qr-print/shared': path.resolve(projectRoot, '../../packages/shared/src/index.ts'),
    },
  },
  server: {
    port: 5173,
    host: true,
  },
});
