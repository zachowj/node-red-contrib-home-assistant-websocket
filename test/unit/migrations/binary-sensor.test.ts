import { isMigrationArray, migrate } from '@ha-websocket/migrations';
import migrations from '@ha-websocket/migrations/nodes/binary-sensor';
import { omit } from 'lodash';
import { describe, expect, it } from 'vitest';

isMigrationArray(migrations);

const VERSION_UNDEFINED = {
    id: 'node.id',
    type: 'ha-binary-sensor',
    name: 'label of node',
    server: 'server.id',
    version: undefined,
};
const VERSION_1 = {
    ...VERSION_UNDEFINED,
    version: 1,
    available: 'true',
    availableType: 'bool',
};

describe('Migrations - binary-sensor Node', function () {
    it('adds the availability defaults from an unversioned config', function () {
        const schema = omit(VERSION_UNDEFINED, 'version');

        expect(migrate(schema)).toEqual(VERSION_1);
    });

    it('adds the availability defaults from version 0', function () {
        expect(migrate({ ...VERSION_UNDEFINED, version: 0 })).toEqual(
            VERSION_1,
        );
    });

    it('keeps availability settings that are already set', function () {
        const schema = {
            ...VERSION_UNDEFINED,
            version: 0,
            available: '$exists(payload)',
            availableType: 'jsonata',
        };

        expect(migrate(schema)).toEqual({ ...schema, version: 1 });
    });
});
