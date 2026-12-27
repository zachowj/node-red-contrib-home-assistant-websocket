import vitest from '@vitest/eslint-plugin';
import { defineConfig, globalIgnores } from 'eslint/config';
import { importX } from 'eslint-plugin-import-x';
import prettier from 'eslint-plugin-prettier/recommended';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import neostandard, { plugins } from 'neostandard';
import tseslint from 'typescript-eslint';

// Server files are transpiled one by one and the migrations package is never
// published, so only src/helpers/migrate.ts, which is bundled, may load it
// (agents/adr/0004)
const migrationsPackageMessage =
    'Take runtime values of the migrations package from src/helpers/migrate, or use `import type`.';

// jQuery belongs in src/editor/node-red/ (agents/adr/0008)
const jqueryMessage =
    'Use the DOM, a lib component or a function of src/editor/node-red/ instead of jQuery.';

// Editor files that still use jQuery. Take a file off when it is converted, and
// add none.
const jqueryAllowlist = [
    'src/editor/entity-value-rows.ts',
    'src/editor/exposenode.ts',
    'src/editor/ha.ts',
    'src/editor/haResources.ts',
    'src/editor/haserver.ts',
    'src/editor/issues.ts',
    'src/editor/noDataAlert.ts',
    'src/editor/sidebar/diagnostics-button.ts',
    'src/editor/sidebar/index.ts',
    'src/editor/sidebar/stacks.ts',
    'src/editor/sidebar/storage-button.ts',
    'src/editor/socialbar.ts',
    'src/editor/utils.ts',
    'src/editor/version.ts',
    'src/nodes/api/editor.ts',
    'src/nodes/config-server/editor.ts',
    'src/nodes/device/editor/index.ts',
    'src/nodes/device/editor/ui.ts',
    'src/nodes/entity-config/editor/editor.ts',
    'src/nodes/entity-config/editor/helpers.ts',
    'src/nodes/events-all/editor.ts',
    'src/nodes/get-entities/editor.ts',
    'src/nodes/get-history/editor.ts',
    'src/nodes/render-template/editor.ts',
    'src/nodes/sentence/editor.ts',
    'src/nodes/tag/editor.ts',
    'src/nodes/time/editor.ts',
    'src/nodes/trigger-state/editor.ts',
    'src/nodes/update-config/editor.ts',
    'src/nodes/wait-until/editor.ts',
    'src/nodes/webhook/editor.ts',
];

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
        files: ['src/**/*.{js,ts}'],
        ignores: [
            'src/helpers/migrate.ts',
            // Editor code, which esbuild bundles
            'src/editor.ts',
            'src/editor/**',
            'src/nodes/**/editor/**',
            'src/nodes/**/editor.*',
        ],
        rules: {
            '@typescript-eslint/no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            regex: '(^@ha-websocket/|/packages/)migrations($|/)',
                            allowTypeImports: true,
                            message: migrationsPackageMessage,
                        },
                    ],
                },
            ],
            'no-restricted-syntax': [
                'error',
                {
                    selector:
                        ':matches(ImportExpression > Literal.source, CallExpression[callee.name="require"] > Literal)[value=/migrations($|\\u002F(src|nodes))/][value=/^@ha-websocket|packages/]',
                    message: migrationsPackageMessage,
                },
            ],
        },
    },
    {
        files: [
            'src/editor.ts',
            'src/editor/**/*.ts',
            'src/nodes/**/editor.ts',
            'src/nodes/**/editor/**/*.ts',
        ],
        ignores: ['src/editor/node-red/**', ...jqueryAllowlist],
        rules: {
            'no-restricted-globals': [
                'error',
                {
                    globals: ['$', 'jQuery'].map((name) => ({
                        name,
                        message: jqueryMessage,
                    })),
                    checkGlobalObject: true,
                },
            ],
            '@typescript-eslint/no-restricted-imports': [
                'error',
                { paths: [{ name: 'jquery', message: jqueryMessage }] },
            ],
            // The types: JQuery, JQuery.TriggeredEvent, typeof jQuery...
            'no-restricted-syntax': [
                'error',
                {
                    selector:
                        ':matches(TSTypeReference, TSQualifiedName, TSTypeQuery, TSInterfaceHeritage) > Identifier[name=/^(jquery|\\$$)/i]',
                    message: jqueryMessage,
                },
            ],
        },
    },
    {
        files: ['**/*.js'],
        rules: {
            '@typescript-eslint/no-require-imports': 'off',
        },
    },
]);
