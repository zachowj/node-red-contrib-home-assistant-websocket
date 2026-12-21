import { describe, expect, it } from 'vitest';

import { NodeType } from '../../../src/const';
import { getExposedSettings } from '../../../src/helpers/exposed-settings';
import { migrate } from '../../../src/helpers/migrate';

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

    it('should give the editor version 1 as the current version', function () {
        const { settings } = getExposedSettings(NodeType.TimeEntity);

        expect(settings?.haTimeEntityVersion.value).toBe(1);
    });
});
