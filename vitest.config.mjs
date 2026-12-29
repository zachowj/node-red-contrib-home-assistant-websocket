import { configDefaults, defineConfig } from 'vitest/config';

import failureLogReporter from './test/helpers/failureLogReporter.ts';

export default defineConfig({
    test: {
        // the 5s default runs out on a busy machine
        testTimeout: 20_000,
        reporters: [...configDefaults.reporters, failureLogReporter()],
        // Browser (Playwright) specs run elsewhere: `test/e2e/` under
        // `pnpm test:e2e`, and packages/ through that package's own vitest
        // config (`pnpm --filter @ha-websocket/editor-components test:browser`).
        exclude: [
            ...configDefaults.exclude,
            'packages/**/*.e2e.spec.ts',
            'test/e2e/**',
        ],
        coverage: {
            provider: 'v8',
            reporter: ['html', 'lcov', 'text-summary'],
            // Only TypeScript: the coverage parser fails on templates
            include: ['src/**/*.ts', 'packages/*/src/**/*.ts'],
            // editor-components coverage comes from its own browser run
            exclude: ['packages/editor-components/**'],
        },
    },
});
