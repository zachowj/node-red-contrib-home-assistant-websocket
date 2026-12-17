import { describe, expect, it } from 'vitest';

import { isMigrationArray, migrate } from '../../../src/helpers/migrate';
import migrations from '../../../src/nodes/entity-config/migrations';

isMigrationArray(migrations);

const VERSION_6 = {
    id: 'node.id',
    type: 'ha-entity-config',
    name: 'label of node',
    server: 'server.id',
    deviceConfig: '',
    entityType: 'switch',
    haConfig: [
        { property: 'name', value: 'Kitchen Light' },
        { property: 'icon', value: '' },
    ],
    resend: false,
    debugEnabled: false,
    version: 6,
};

const VERSION_7 = {
    ...VERSION_6,
    version: 7,
    persistConfig: false,
};

describe('Migrations - Entity Config Node', function () {
    it('updates version 6 to version 7 without keeping runtime changes', function () {
        const migratedSchema = migrate(VERSION_6);

        expect(migratedSchema).toEqual(VERSION_7);
        expect(migratedSchema.haConfig).not.toContainEqual(
            expect.objectContaining({ property: 'object_id' }),
        );
    });

    it('keeps an entity ID when one is set', function () {
        const schema = {
            ...VERSION_7,
            haConfig: [
                ...VERSION_6.haConfig,
                { property: 'object_id', value: 'kitchen_main' },
            ],
        };

        expect(migrate(schema)).toEqual(schema);
    });
});
