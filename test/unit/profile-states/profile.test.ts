import { describe, expect, it } from 'vitest';

import { summarizeProfile } from '../../../scripts/profile-states/profile';

const node = (
    id: number,
    functionName: string,
    url = '',
    children: number[] = [],
) => ({
    id,
    callFrame: {
        functionName,
        url,
        scriptId: '0',
        lineNumber: 0,
        columnNumber: 0,
    },
    children,
});

describe('summarizeProfile', function () {
    it("summarizes a profile without the profiler's own time", function () {
        const summary = summarizeProfile({
            nodes: [
                node(1, '(root)', '', [2, 3, 4, 6]),
                node(2, '(idle)'),
                node(3, '(garbage collector)'),
                node(4, 'applyUpdates', '/lib/haws.cjs', [5]),
                node(5, 'onClientStates', '/dist/index.js'),
                node(6, 'post', 'node:inspector'),
            ],
            samples: [6, 2, 3, 4, 5, 5],
            timeDeltas: [9000, 6000, 1000, 1000, 1500, 500],
        });

        expect(summary).toEqual({
            busy: 40,
            busyMs: 4,
            gc: 10,
            stateUpdates: 30,
            top: [
                ['onClientStates index.js', 20],
                ['(garbage collector)', 10],
                ['applyUpdates haws.cjs', 10],
            ],
        });
    });

    it.each([
        ['processEvent', '/lib/haws.cjs', 25],
        ['processEvent', '/dist/index.js', 0],
    ])(
        'counts %s of %s as %i%% state updates',
        function (functionName, url, stateUpdates) {
            const summary = summarizeProfile({
                nodes: [
                    node(1, '(root)', '', [2, 3]),
                    node(2, '(idle)'),
                    node(3, functionName, url),
                ],
                samples: [2, 3],
                timeDeltas: [3000, 1000],
            });

            expect(summary.stateUpdates).toBe(stateUpdates);
        },
    );
});
