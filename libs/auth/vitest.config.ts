import { defineConfig } from 'vitest/config';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

// ESM-safe __dirname equivalent — resolves to libs/auth/
const __dirname = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root: __dirname,
  test: {
    globals: false,  // explicit imports from vitest keep the file portable
    environment: 'node',
    include: ['src/**/*.spec.ts'],
    reporters: ['verbose'],
  },
  resolve: {
    // Map @secure/data to its TypeScript source so vitest can process it
    // without needing a pre-built dist/ directory.
    alias: {
      '@secure/data': resolve(__dirname, '../data/src/index.ts'),
    },
  },
});
