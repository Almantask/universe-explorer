import { defineConfig } from 'vite';

export default defineConfig({
  // Relative links, because GitHub Pages serves the site from /universe-explorer/ rather than the root.
  base: './',
  server: { port: 5180, strictPort: true },
});
