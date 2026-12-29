import { describe, expect, it } from 'vitest';

import { getPortMap } from './port-map.js';

describe('getPortMap', () => {
    it.each([
        ['no custom outputs', [], 0, { 0: 0, 1: 1 }],
        ['untouched outputs', [2, 3], 2, { 0: 0, 1: 1, 2: 2, 3: 3 }],
        ['moved outputs', [3, 2], 2, { 0: 0, 1: 1, 2: 3, 3: 2 }],
        ['a removed output', [3], 2, { 0: 0, 1: 1, 2: -1, 3: 2 }],
        ['a new output', [2, 3], 1, { 0: 0, 1: 1, 2: 2, 3: 3 }],
        ['all outputs removed', [], 2, { 0: 0, 1: 1, 2: -1, 3: -1 }],
    ])('maps %s', (_name, ports, stored, map) => {
        expect(getPortMap(ports, stored)).toEqual(map);
    });
});
