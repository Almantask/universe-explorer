import { defineConfig } from '@playwright/test';

const PORT = 5287;

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  timeout: 55_000,
  // A laptop that has slowed itself down needs more than the usual 5 seconds.
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 2,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Uses the installed browser, so nothing extra is downloaded. Override with BROWSER_CHANNEL=chrome.
    channel: process.env.BROWSER_CHANNEL ?? 'msedge',
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist'] },
  },
  projects: [
    { name: 'checks', testIgnore: /performance/ },
    // Timed on its own, so other tests do not slow it down.
    { name: 'performance', testMatch: /performance/, dependencies: ['checks'] },
  ],
  // Tests a built copy, so a running dev server is left alone.
  webServer: {
    command: `npx vite build --mode e2e --outDir dist-e2e --logLevel warn && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
