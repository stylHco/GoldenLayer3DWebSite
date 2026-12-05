import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  // '/' for Cloudflare Pages; the GitHub Pages workflow sets BASE_PATH=/<repo-name>/
  base: process.env.BASE_PATH ?? '/',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), admin: resolve(import.meta.dirname, 'admin/index.html') } }
  },
  server: { proxy: { '/api': 'http://localhost:8788' } }
});
