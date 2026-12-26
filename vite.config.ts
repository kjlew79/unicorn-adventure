import { defineConfig } from 'vite';

export default defineConfig({
  base: '/unicorn-adventure/',
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
