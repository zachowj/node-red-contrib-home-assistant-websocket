import { describe, expect, it } from 'vitest';

import {
    changedLines,
    ignorePatterns,
    lineStatuses,
    uncovered,
} from '../../scripts/coverage-patch.mjs';

const lcov = (...rows: string[]) =>
    ['SF:src/a.ts', ...rows, 'end_of_record', ''].join('\n');

describe('coverage:patch', () => {
    it('reads the added and changed lines of a diff', () => {
        const diff = [
            '--- a/src/a.ts',
            '+++ b/src/a.ts',
            '@@ -1 +1 @@',
            '@@ -5,2 +6,3 @@ function f() {',
            '@@ -20,4 +21,0 @@',
            '--- a/src/gone.ts',
            '+++ /dev/null',
            '@@ -1,2 +0,0 @@',
        ].join('\n');

        expect(changedLines(diff)).toEqual(
            new Map([['src/a.ts', new Set([1, 6, 7, 8])]]),
        );
    });

    it('lists changed lines that were missed or partly covered', () => {
        const report = lineStatuses(
            lcov(
                'DA:1,0',
                'DA:2,3',
                'BRDA:2,0,0,3',
                'BRDA:2,0,1,0',
                'DA:3,1',
                'DA:4,0',
            ),
        );
        const changed = new Map([['src/a.ts', new Set([1, 2, 3, 9])]]);

        expect(uncovered(changed, [report])).toEqual([
            { file: 'src/a.ts', line: 1, status: 'missed' },
            { file: 'src/a.ts', line: 2, status: 'partial' },
        ]);
    });

    it('takes the best status a line has across the reports', () => {
        const reports = [
            lineStatuses(lcov('DA:1,0')),
            lineStatuses(
                ['SF:a.ts', 'DA:1,1', 'end_of_record'].join('\n'),
                'src',
            ),
        ];
        const changed = new Map([['src/a.ts', new Set([1])]]);

        expect(uncovered(changed, reports)).toEqual([]);
    });

    it('leaves out the files codecov.yml ignores', () => {
        const ignored = ignorePatterns(
            'ignore:\n  - src/editor.*\n  - src/nodes/*/editor/**\ncomment:\n',
        );
        const matches = (file: string) =>
            ignored.some((pattern) => pattern.test(file));

        expect(matches('src/editor.ts')).toBe(true);
        expect(matches('src/nodes/action/editor/data.ts')).toBe(true);
        expect(matches('src/editorTools.ts')).toBe(false);
        expect(matches('src/nodes/action/index.ts')).toBe(false);
    });
});
