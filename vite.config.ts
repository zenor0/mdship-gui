import { defineConfig } from 'vite-plus';

export default defineConfig({
  fmt: {
    semi: true,
    singleQuote: true,
  },
  run: {
    tasks: {
      'sync:pdfjs-assets': {
        command: 'node scripts/sync-pdfjs-assets.mjs',
        cache: false,
      },
    },
  },
  staged: {
    '*': 'vp check --fix',
  },
  test: {
    passWithNoTests: true,
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
});
