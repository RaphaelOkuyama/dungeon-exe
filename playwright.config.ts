import { defineConfig } from '@playwright/test';

const port = Number(process.env['PLAYWRIGHT_PORT'] ?? 4173);
const local = `http://localhost:${port}`;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  retries: 0,
  fullyParallel: false,
  reporter: [['list']],
  use: {
    baseURL: local,
    viewport: { width: 1440, height: 860 },
    channel: process.env['PLAYWRIGHT_CHROMIUM_CHANNEL'],
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
    launchOptions: {
      args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'],
    },
  },
  webServer: {
    command: `node node_modules/vite/bin/vite.js build && node node_modules/vite/bin/vite.js preview --port ${port} --strictPort`,
    cwd: 'apps/game',
    url: local,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
