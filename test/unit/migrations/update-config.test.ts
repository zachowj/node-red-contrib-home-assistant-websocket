import { describe, expect, it } from 'vitest';

import { NodeType } from '../../../src/const';
import { migrate } from '../../../src/helpers/migrate';

describe('Migrations - Update Config Node', function () {
    it('should migrate a node without a version to version 0', function () {
        const migratedSchema = migrate({
            id: 'node.id',
            type: NodeType.UpdateConfig,
        });

        expect(migratedSchema).toEqual({
            id: 'node.id',
            type: NodeType.UpdateConfig,
            version: 0,
        });
    });
});
