import { isMigrationArray } from '@ha-websocket/migrations';
import numberMigrations from '@ha-websocket/migrations/nodes/number';
import selectMigrations from '@ha-websocket/migrations/nodes/select';
import textMigrations from '@ha-websocket/migrations/nodes/text';
import timeEntityMigrations from '@ha-websocket/migrations/nodes/time-entity';
import { describe, expect, it } from 'vitest';

describe.each([
    { name: 'number', migrations: numberMigrations, version: 2 },
    { name: 'select', migrations: selectMigrations, version: 2 },
    { name: 'text', migrations: textMigrations, version: 2 },
    { name: 'time entity', migrations: timeEntityMigrations, version: 1 },
])('$name migrations', function ({ migrations, version }) {
    isMigrationArray(migrations);
    const previous = {
        id: 'node.id',
        mode: 'set',
        value: 'payload',
        valueType: 'msg',
        version: version - 1,
    };

    it(`adds the default Available in version ${version}`, function () {
        const migrated = migrations
            .find((migration) => migration.version === version)!
            .up(previous);

        expect(migrated).toEqual({
            ...previous,
            version,
            available: 'true',
            availableType: 'bool',
        });
    });

    it('keeps an Available that is already set', function () {
        const migrated = migrations
            .find((migration) => migration.version === version)!
            .up({ ...previous, available: 'x', availableType: 'msg' });

        expect(migrated).toMatchObject({
            available: 'x',
            availableType: 'msg',
        });
    });
});
