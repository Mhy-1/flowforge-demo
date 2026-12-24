import { defineConfig } from '@playwright/test';

const port = Number(process.env.FLOWFORGE_TEST_PORT ?? '3187');
const baseURL = 'http://127.0.0.1:' + port;

export default defineConfig({
  testDir: './tests/e2e',
  use: {
    baseURL,
    contextOptions: { reducedMotion: 'reduce' },
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH },
  },
  webServer: {
    command: 'npm run start -- -H 127.0.0.1 -p ' + port,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60000,
  },
});
