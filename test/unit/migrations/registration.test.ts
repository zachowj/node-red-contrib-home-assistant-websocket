import { Migration, migrationsByType } from '@ha-websocket/migrations';
import { describe, expect, it } from 'vitest';

const migrationFiles = import.meta.glob<Migration[]>(
    '../../../packages/migrations/src/nodes/*/migrations.ts',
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
