import { describe, expect, it } from 'vitest';

import { isMigrationArray } from '../../../src/helpers/migrate';
import numberMigrations from '../../../src/nodes/number/migrations';
import selectMigrations from '../../../src/nodes/select/migrations';
import textMigrations from '../../../src/nodes/text/migrations';
import timeEntityMigrations from '../../../src/nodes/time-entity/migrations';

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
