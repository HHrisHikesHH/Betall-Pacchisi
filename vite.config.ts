/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { storyPages } from './scripts/story-pages';

export default defineConfig({
  // Served from the domain root (Cloudflare Pages); a GitHub Pages project site would need '/<repo>/' (see docs/HOSTING.md).
  base: '/',
  plugins: [react(), storyPages(import.meta.dirname)],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
});
