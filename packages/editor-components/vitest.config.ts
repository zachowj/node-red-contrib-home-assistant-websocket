/// <reference types="node" />
import path from 'node:path';

import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

import { dragSlowly } from './src/test-helpers/drag-command.js';

const dirname = import.meta.dirname;

// Set SKIP_BROWSER_TESTS=1 to run only unit tests without Playwright.
const enableBrowserTests = process.env.SKIP_BROWSER_TESTS !== '1';

type BrowserName = 'chromium' | 'firefox' | 'webkit';

// Set BROWSERS=chromium,firefox,webkit to pick the e2e browsers (default: all three).
const e2eBrowsers = (process.env.BROWSERS ?? 'chromium,firefox,webkit')
    .split(',')
    .map((b) => b.trim()) as BrowserName[];

// One browser suite at a time on this machine, over all worktrees
const globalSetup = path.join(dirname, '../../test/helpers/browserLock.ts');

const browser = (browsers: BrowserName[] = ['chromium']) => ({
    enabled: true,
    headless: true,
    provider: playwright({}),
    instances: browsers.map((name) => ({ browser: name })),
    commands: { dragSlowly },
});

export default defineConfig({
    test: {
        // v8 coverage works in browser mode on Chromium only; CI runs
        // `--coverage` with BROWSERS=chromium
        coverage: {
            provider: 'v8',
            reporter: ['html', 'lcov', 'text-summary'],
            include: ['src/**/*.ts'],
            exclude: [
                'src/**/*.spec.ts',
                'src/**/*.stories.ts',
                'src/test-helpers/**',
                // a demo page, not a library component
                'src/components/ConditionsEditorDemo/**',
            ],
        },
        projects: [
            {
                test: {
                    name: 'unit',
                    // the 5s default runs out on a busy machine
                    testTimeout: 20_000,
                    hookTimeout: 20_000,
                    include: [
                        'src/utils/**/*.spec.ts',
                        // value contract tests; each one picks jsdom itself
                        'src/components/**/*.value.spec.ts',
                    ],
                },
            },
            ...(enableBrowserTests
                ? [
                      // Component tests run in a real browser via Vitest browser mode.
                      {
                          test: {
                              name: 'e2e',
                              globalSetup,
                              include: ['src/components/**/*.e2e.spec.ts'],
                              setupFiles: [
                                  'src/test-helpers/install-red-i18n.ts',
                              ],
                              browser: browser(e2eBrowsers),
                              // a first render can outlast the 1s default on a
                              // busy machine
                              expect: { poll: { timeout: 10_000 } },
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
                              globalSetup,
                              browser: browser(),
                          },
                      },
                  ]
                : []),
        ],
    },
});
