import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// `base` lets the app be served from a GitHub Pages sub-path (set BASE_PATH=/jyn-search/ in CI).
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@huggingface/transformers'] },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
});
