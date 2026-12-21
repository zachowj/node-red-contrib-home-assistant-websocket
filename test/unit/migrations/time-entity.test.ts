import { getCurrentVersion, migrate } from '@ha-websocket/migrations';
import { describe, expect, it } from 'vitest';

import { NodeType } from '../../../src/const';

describe('Migrations - Time Entity Node', function () {
    it('should add the availability settings to a version 0 node', function () {
        const migratedSchema = migrate({
            id: 'node.id',
            type: NodeType.TimeEntity,
            version: 0,
        });

        expect(migratedSchema).toEqual({
            id: 'node.id',
            type: NodeType.TimeEntity,
            version: 1,
            available: 'true',
            availableType: 'bool',
        });
    });

    it('should have version 1 as the current version', function () {
        expect(getCurrentVersion(NodeType.TimeEntity)).toBe(1);
    });
});
