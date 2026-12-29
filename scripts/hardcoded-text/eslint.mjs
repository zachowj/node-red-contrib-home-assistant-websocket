import { EXCEPTIONS } from './exceptions.mjs';
import { rule } from './rule.mjs';

/** The TypeScript the lint rule covers, relative to the repo root */
export const EDITOR_FILES = [
    'src/editor.ts',
    'src/editor/**/*.ts',
    'src/nodes/**/editor*.ts',
    'src/nodes/**/editor/**/*.ts',
    'packages/editor-components/src/**/*.ts',
];

/** Files in those folders that no user sees */
export const NOT_SHIPPED = [
    '**/*.{spec,stories}.ts',
    '**/*.d.ts',
    'packages/editor-components/src/test-helpers/**',
    'packages/editor-components/src/utils/field-kind-samples.ts',
    'packages/editor-components/src/components/ConditionsEditorDemo/**',
    // exported, but no editor uses it
    'packages/editor-components/src/components/HaConditionsNodeEditor/**',
];

const PACKAGE = 'packages/editor-components/';

/**
 * The patterns one ESLint config takes, relative to its folder: the package's
 * own, or the root's, which leaves the package's out
 */
const forConfig = (patterns, inPackage) =>
    patterns.flatMap((pattern) => {
        if (pattern.startsWith('**/')) return [pattern];
        if (pattern.startsWith(PACKAGE) !== inPackage) return [];
        return [inPackage ? pattern.slice(PACKAGE.length) : pattern];
    });

/** The ESLint config that checks the root's or the package's editor code */
export const hardcodedText = ({ inPackage = false } = {}) => ({
    files: forConfig(EDITOR_FILES, inPackage),
    ignores: forConfig(NOT_SHIPPED, inPackage),
    plugins: { 'hardcoded-text': { rules: { 'no-hardcoded-text': rule } } },
    rules: {
        'hardcoded-text/no-hardcoded-text': ['error', { allow: EXCEPTIONS }],
    },
});
