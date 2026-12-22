import { getCurrentVersion, migrate } from '@ha-websocket/migrations';
import { describe, expect, it } from 'vitest';

import { NodeType } from '../../../src/const';

describe('Migrations - Number Node', function () {
    it('should migrate an unversioned node through every version', function () {
        const migrated = migrate({
            id: 'node.id',
            type: NodeType.Number,
            mode: 'out',
        });

        expect(migrated).toEqual({
            id: 'node.id',
            type: NodeType.Number,
            version: 2,
            mode: 'set',
            available: 'true',
            availableType: 'bool',
        });
    });

    it.each([
        ['out', 'set'],
        ['in', 'listen'],
        [undefined, 'listen'],
    ])('should map version 0 mode %s to %s', function (mode, expected) {
        const migrated = migrate({
            id: 'node.id',
            type: NodeType.Number,
            version: 0,
            mode,
        });

        expect(migrated.mode).toBe(expected);
    });

    it('should add the availability settings to a version 0 node', function () {
        expect(
            migrate({ id: 'node.id', type: NodeType.Number, version: 0 }),
        ).toEqual({
            id: 'node.id',
            type: NodeType.Number,
            version: 2,
            mode: 'listen',
            available: 'true',
            availableType: 'bool',
        });
    });

    it('should keep existing availability settings', function () {
        const migrated = migrate({
            id: 'node.id',
            type: NodeType.Number,
            version: 1,
            mode: 'set',
            available: 'flow.ok',
            availableType: 'flow',
        });

        expect(migrated).toEqual({
            id: 'node.id',
            type: NodeType.Number,
            version: 2,
            mode: 'set',
            available: 'flow.ok',
            availableType: 'flow',
        });
    });

    it('should have version 2 as the current version', function () {
        expect(getCurrentVersion(NodeType.Number)).toBe(2);
    });
});
