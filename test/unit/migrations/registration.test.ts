import { describe, expect, it } from 'vitest';

import { Migration, migrationsByType } from '../../../src/helpers/migrate';

const migrationFiles = import.meta.glob<Migration[]>(
    '../../../src/nodes/*/migrations.ts',
    { eager: true, import: 'default' },
);

describe('Migrations - registration', function () {
    it('should register the migrations file of every node', function () {
        const registered = new Set(Object.values(migrationsByType));
        const unregistered = Object.entries(migrationFiles)
            .filter(([, migrations]) => !registered.has(migrations))
            .map(([path]) => path);

        expect(Object.keys(migrationFiles)).not.toHaveLength(0);
        expect(unregistered).toEqual([]);
    });
});
