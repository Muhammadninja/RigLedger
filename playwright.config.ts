import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
const channel = process.env.PLAYWRIGHT_CHANNEL || (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined);
export default defineConfig({
    webServer: { command: 'node scripts/serve-web.cjs', url: 'http://127.0.0.1:8094', reuseExistingServer: false },
    projects: [{ name: 'mobile', use: { viewport: { width: 390, height: 844 } } }, { name: 'desktop', use: { viewport: { width: 1440, height: 1000 } } }],
    testDir: './tests/browser', timeout: 45000, workers: 1,
    use: { channel, baseURL: 'http://127.0.0.1:8094', viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York', trace: 'retain-on-failure' },
});
