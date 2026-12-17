import { fixupPluginRules } from '@eslint/compat';
import vitest from '@vitest/eslint-plugin';
import { defineConfig, globalIgnores } from 'eslint/config';
import { importX } from 'eslint-plugin-import-x';
import prettier from 'eslint-plugin-prettier/recommended';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import sortRequires from 'eslint-plugin-sort-requires';
import neostandard, { plugins } from 'neostandard';
import tseslint from 'typescript-eslint';

export default defineConfig([
    globalIgnores([
        '**/.*',
        '**/.*/**',
        '**/*.{cjs,mjs}',
        '**/coverage/',
        '**/dist/',
        '**/test-results/',
        '**/storybook-static/',
        'resources/',
    ]),
    // Prettier handles formatting, so neostandard's style rules stay off.
    neostandard({ ts: true, noStyle: true, noJsx: true }),
    tseslint.configs.recommended,
    vitest.configs.recommended,
    prettier,
    {
        linterOptions: { reportUnusedDisableDirectives: 'off' },
        plugins: {
            '@stylistic': plugins['@stylistic'],
            'import-x': importX,
            'simple-import-sort': simpleImportSort,
        },
        rules: {
            // Carried over from the standard config, which neostandard replaces.
            '@stylistic/lines-between-class-members': [
                'error',
                'always',
                { exceptAfterSingleLine: true },
            ],
            '@stylistic/spaced-comment': [
                'error',
                'always',
                {
                    line: { markers: ['*package', '!', '/', ',', '='] },
                    block: {
                        balanced: true,
                        markers: [
                            '*package',
                            '!',
                            ',',
                            ':',
                            '::',
                            'flow-include',
                        ],
                        exceptions: ['*'],
                    },
                },
            ],
            'dot-notation': ['error', { allowKeywords: true }],
            'import-x/export': 'error',
            'import-x/first': 'error',
            'import-x/no-absolute-path': [
                'error',
                { esmodule: true, commonjs: true, amd: false },
            ],
            'import-x/no-duplicates': 'error',
            'import-x/no-named-default': 'error',
            'import-x/no-webpack-loader-syntax': 'error',
            'n/no-deprecated-api': 'error',
            '@typescript-eslint/no-unused-expressions': [
                'error',
                {
                    allowShortCircuit: false,
                    allowTaggedTemplates: false,
                    allowTernary: false,
                },
            ],

            'simple-import-sort/imports': 'error',
            'simple-import-sort/exports': 'error',
            '@typescript-eslint/no-explicit-any': 'off',
            '@typescript-eslint/no-unused-vars': [
                'error',
                { caughtErrors: 'none' },
            ],
            '@typescript-eslint/ban-ts-comment': [
                'error',
                { 'ts-ignore': 'allow-with-description' },
            ],
            'no-prototype-builtins': 'off',
        },
    },
    {
        files: ['**/*.js'],
        // sort-requires predates ESLint 10's rule API.
        plugins: { 'sort-requires': fixupPluginRules(sortRequires) },
        rules: {
            'sort-requires/sort-requires': 'error',
            '@typescript-eslint/no-require-imports': 'off',
        },
    },
]);
