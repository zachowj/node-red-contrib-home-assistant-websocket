import { ALLOWED } from './allowed.mjs';
import { rule } from './rule.mjs';

/** The ESLint config that checks `files` for hardcoded text */
export const hardcodedText = ({ files, ignores = [] }) => ({
    files,
    ignores,
    plugins: { 'hardcoded-text': { rules: { 'no-hardcoded-text': rule } } },
    rules: {
        'hardcoded-text/no-hardcoded-text': ['error', { allow: ALLOWED }],
    },
});
