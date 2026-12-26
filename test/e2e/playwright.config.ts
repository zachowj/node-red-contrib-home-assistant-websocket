import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: __dirname,
    testMatch: '*.spec.ts',
    // Playwright empties this before it waits for the browser lock, so a run
    // that may queue behind another needs its own folder (--output)
    outputDir: '../../test-results/e2e',
    globalSetup: './global-setup.ts',
    // One Node-RED serves every test, and none of them deploys
    fullyParallel: true,
    // Loading the editor alone takes over 30s when every worker starts one on a
    // busy machine
    timeout: 60_000,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    // The 4-vCPU CI runner would get 2 (half its cores); Node-RED shares it, so
    // not all 4. Locally, half the cores is more browsers than a machine with
    // many cores and little memory can run
    workers: 3,
    reporter: process.env.CI ? [['github'], ['list']] : 'list',
    projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
    use: { trace: 'retain-on-failure' },
});
