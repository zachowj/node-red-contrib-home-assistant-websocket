// Package-scoped rules on top of the repo root config (Lit and Storybook).
import { defineConfig } from 'eslint/config';
import lit from 'eslint-plugin-lit';
import storybook from 'eslint-plugin-storybook';

import root from '../../eslint.config.mjs';
import { hardcodedText } from '../../scripts/hardcoded-text/eslint.mjs';

export default defineConfig([
    root,
    lit.configs['flat/recommended'],
    storybook.configs['flat/recommended'],
    {
        rules: {
            'no-console': ['warn', { allow: ['warn', 'error'] }],
            // The root's rule for server files, whose `src/**` matches here
            // too: esbuild bundles this package, so it can take runtime
            // values from the migrations package (ADR 0004).
            '@typescript-eslint/no-restricted-imports': 'off',
            // Types and decorated classes are declared after use in this package.
            'no-use-before-define': 'off',
            '@typescript-eslint/no-unused-vars': [
                'error',
                {
                    caughtErrors: 'none',
                    argsIgnorePattern: '^_',
                    varsIgnorePattern: '^_',
                },
            ],
        },
    },
    hardcodedText({ inPackage: true }),
    {
        files: ['**/*.spec.ts', '**/*.stories.ts', 'src/test-helpers/**'],
        rules: { 'no-console': 'off' },
    },
    {
        files: ['**/*.e2e.spec.ts'],
        rules: {
            'vitest/expect-expect': [
                'error',
                { assertFunctionNames: ['expect', 'expectJustBelow'] },
            ],
        },
    },
]);
