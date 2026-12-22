import { isMigrationArray, migrate } from '@ha-websocket/migrations';
import migrations from '@ha-websocket/migrations/nodes/entity-config';
import { omit } from 'lodash';
import { describe, expect, it } from 'vitest';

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

describe('Migrations - Entity Config Node, earlier versions', function () {
    it.each([undefined, 0, 1, 2, 3, 4, 5])(
        'migrates version %s to the latest version',
        function (version) {
            const rest = omit(VERSION_7, ['version', 'persistConfig']);
            const schema = version === undefined ? rest : { ...rest, version };

            expect(migrate(schema)).toEqual(VERSION_7);
        },
    );
});
