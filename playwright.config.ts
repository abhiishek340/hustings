import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const PORT = Number(process.env['E2E_PORT'] ?? 4399);
// Every run starts from an empty data folder, which is also the fresh-install test.
process.env['E2E_HOME'] ??= mkdtempSync(join(tmpdir(), 'hustings-e2e-'));

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  workers: process.env['CI'] ? 2 : 4,
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `node apps/cli/src/main.ts serve --no-open --port ${PORT}`,
    url: `http://localhost:${PORT}/api/meta`,
    env: { HUSTINGS_HOME: process.env['E2E_HOME'] },
    reuseExistingServer: false,
  },
});
