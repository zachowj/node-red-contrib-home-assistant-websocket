/// <reference types="node" />
import path from 'node:path';

import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

const dirname = import.meta.dirname;

// Set SKIP_BROWSER_TESTS=1 to run only unit tests without Playwright.
const enableBrowserTests = process.env.SKIP_BROWSER_TESTS !== '1';

const browser = () => ({
    enabled: true,
    headless: true,
    provider: playwright({}),
    instances: [{ browser: 'chromium' as const }],
});

export default defineConfig({
    test: {
        projects: [
            {
                test: {
                    name: 'unit',
                    include: ['src/utils/**/*.spec.ts'],
                },
            },
            ...(enableBrowserTests
                ? [
                      // Component tests run in a real browser via Vitest browser mode.
                      {
                          test: {
                              name: 'e2e',
                              include: ['src/components/**/*.e2e.spec.ts'],
                              setupFiles: [
                                  'src/test-helpers/install-red-i18n.ts',
                              ],
                              browser: browser(),
                          },
                      },
                      // Every story in .storybook/main.ts `stories` is a test; play functions run as
                      // assertions. More info: https://storybook.js.org/docs/writing-tests/integrations/vitest-addon
                      {
                          extends: true as const,
                          plugins: [
                              storybookTest({
                                  configDir: path.join(dirname, '.storybook'),
                              }),
                          ],
                          test: {
                              name: 'storybook',
                              browser: browser(),
                          },
                      },
                  ]
                : []),
        ],
    },
});
