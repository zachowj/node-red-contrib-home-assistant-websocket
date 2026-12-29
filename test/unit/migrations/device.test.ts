import { isMigrationArray, migrate } from '@ha-websocket/migrations';
import migrations from '@ha-websocket/migrations/nodes/device';
import { describe, expect, it } from 'vitest';

isMigrationArray(migrations);

const VERSION_UNDEFINED = {
    id: 'node.id',
    type: 'ha-device',
    name: 'label of node',
    server: 'server.id',
    exposeToHomeAssistant: false,
    haConfig: [
        { property: 'name', value: '' },
        { property: 'icon', value: '' },
    ],
    inputs: 0,
    deviceType: 'trigger',
    device: 'device-id',
    capabilities: [],
    outputProperties: [
        {
            property: 'payload',
            propertyType: 'msg',
            value: '',
            valueType: 'eventData',
        },
        {
            property: 'topic',
            propertyType: 'msg',
            value: '',
            valueType: 'triggerId',
        },
    ],
};
const VERSION_0 = {
    ...VERSION_UNDEFINED,
    version: 0,
};
const VERSION_1 = {
    ...VERSION_0,
    version: 1,
    exposeAsEntityConfig: '',
    exposeToHomeAssistant: undefined,
    haConfig: undefined,
};

const CAPABILITIES = [
    { name: 'level', type: 'number', value: 42 },
    { name: 'note', type: 'string', value: 'hi' },
    {
        name: 'for',
        type: 'positive_time_period_dict',
        value: 3,
        unit: 'minutes',
    },
];

const ACTION_VERSION_1 = {
    ...VERSION_1,
    deviceType: 'action',
    capabilities: CAPABILITIES,
};

describe('Migrations - Device Node', function () {
    describe('Version 0', function () {
        it('should add version 0 to schema when no version is defined', function () {
            const migrate = migrations.find((m) => m.version === 0);
            const migratedSchema = migrate?.up(VERSION_UNDEFINED);
            expect(migratedSchema).toEqual(VERSION_0);
        });
    });

    describe('Version 1', function () {
        it('should add version 1 to schema when no version is defined', function () {
            const migrate = migrations.find((m) => m.version === 1);
            const migratedSchema = migrate?.up(VERSION_0);
            expect(migratedSchema).toEqual(VERSION_1);
        });
    });

    describe('Version 2', function () {
        const up = () => migrations.find((m) => m.version === 2)?.up;

        it('should mark the capabilities of an action as fixed values', function () {
            expect(up()?.(ACTION_VERSION_1)).toEqual({
                ...ACTION_VERSION_1,
                version: 2,
                capabilities: CAPABILITIES.map((capability) => ({
                    ...capability,
                    valueType: 'value',
                })),
            });
        });

        it('should leave the capabilities of a trigger as they are', function () {
            const trigger = { ...VERSION_1, capabilities: CAPABILITIES };
            expect(up()?.(trigger)).toEqual({ ...trigger, version: 2 });
        });

        it('should accept an action without capabilities', function () {
            const action = { ...ACTION_VERSION_1, capabilities: undefined };
            expect(up()?.(action)).toEqual({ ...action, version: 2 });
        });
    });

    it('should update an undefined version to current version', function () {
        const migratedSchema = migrate(VERSION_UNDEFINED);
        expect(migratedSchema).toEqual({ ...VERSION_1, version: 2 });
    });
});
