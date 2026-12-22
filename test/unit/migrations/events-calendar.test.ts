import { getCurrentVersion, migrate } from '@ha-websocket/migrations';
import { describe, expect, it } from 'vitest';

import { NodeType } from '../../../src/const';

describe('Migrations - Events Calendar Node', function () {
    it('should set an unversioned node to version 0', function () {
        expect(
            migrate({
                id: 'node.id',
                type: NodeType.EventsCalendar,
                name: 'node',
            }),
        ).toEqual({
            id: 'node.id',
            type: NodeType.EventsCalendar,
            name: 'node',
            version: 0,
        });
    });

    it('should have version 0 as the current version', function () {
        expect(getCurrentVersion(NodeType.EventsCalendar)).toBe(0);
    });
});
