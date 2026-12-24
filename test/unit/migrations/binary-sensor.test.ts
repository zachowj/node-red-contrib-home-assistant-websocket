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
const VERSION_2 = {
    ...VERSION_1,
    version: 2,
    mode: 'set',
    inputs: 1,
    outputs: 1,
    exposeAsEntityConfig: '',
};

describe('Migrations - binary-sensor Node', function () {
    it('adds the availability defaults from an unversioned config', function () {
        const schema = omit(VERSION_UNDEFINED, 'version');

        expect(migrate(schema)).toEqual(VERSION_2);
    });

    it('adds the availability defaults from version 0', function () {
        expect(migrate({ ...VERSION_UNDEFINED, version: 0 })).toEqual(
            VERSION_2,
        );
    });

    it('keeps availability settings that are already set', function () {
        const schema = {
            ...VERSION_UNDEFINED,
            version: 0,
            available: '$exists(payload)',
            availableType: 'jsonata',
        };

        expect(migrate(schema)).toEqual({
            ...VERSION_2,
            available: '$exists(payload)',
            availableType: 'jsonata',
        });
    });

    it('makes a version 1 node a Set node', function () {
        expect(migrate(VERSION_1)).toEqual(VERSION_2);
    });
});
