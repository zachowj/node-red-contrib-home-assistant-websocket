import { defineConfig, devices } from '@playwright/test';

import { NODE_RED_PACKAGE } from './env';

export default defineConfig({
    testDir: __dirname,
    testMatch: '*.spec.ts',
    outputDir: `../../test-results/${NODE_RED_PACKAGE}`,
    globalSetup: './global-setup.ts',
    // One Node-RED serves every test, and none of them deploys
    fullyParallel: true,
    // Loading the editor alone takes over 30s when every worker starts one on a
    // busy machine
    timeout: 60_000,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [['github'], ['list']] : 'list',
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
    use: { trace: 'retain-on-failure' },
});
