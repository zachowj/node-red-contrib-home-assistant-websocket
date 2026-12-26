import { afterEach, describe, expect, it } from 'vitest';

import ConfigError from '../../../src/common/errors/ConfigError';
import { NodeType } from '../../../src/const';
import { getCurrentVersion } from '../../../src/helpers/migrate';
import actionNode from '../../../src/nodes/action';
import apiNode from '../../../src/nodes/api';
import binarySensorNode from '../../../src/nodes/binary-sensor';
import buttonNode from '../../../src/nodes/button';
import currentStateNode from '../../../src/nodes/current-state';
import deviceNode from '../../../src/nodes/device';
import eventsAllNode from '../../../src/nodes/events-all';
import eventsCalendarNode from '../../../src/nodes/events-calendar';
import eventsStateNode from '../../../src/nodes/events-state';
import fireEventNode from '../../../src/nodes/fire-event';
import getEntitiesNode from '../../../src/nodes/get-entities';
import getHistoryNode from '../../../src/nodes/get-history';
import numberNode from '../../../src/nodes/number';
import pollStateNode from '../../../src/nodes/poll-state';
import renderTemplateNode from '../../../src/nodes/render-template';
import selectNode from '../../../src/nodes/select';
import sensorNode from '../../../src/nodes/sensor';
import sentenceNode from '../../../src/nodes/sentence';
import switchNode from '../../../src/nodes/switch';
import tagNode from '../../../src/nodes/tag';
import textNode from '../../../src/nodes/text';
import timeNode from '../../../src/nodes/time';
import timeEntityNode from '../../../src/nodes/time-entity';
import triggerStateNode from '../../../src/nodes/trigger-state';
import updateConfigNode from '../../../src/nodes/update-config';
import waitUntilNode from '../../../src/nodes/wait-until';
import webhookNode from '../../../src/nodes/webhook';
import zoneNode from '../../../src/nodes/zone';
import { entity } from '../../helpers/controllerTestUtils';
import {
    buildNode,
    closeAllNodes,
    createEntityConfig,
    createServer,
    fixtureConfig,
    removeNode,
    RuntimeNode,
    SERVER_ID,
    setupNodeHarnessGlobals,
} from '../../helpers/nodeHarness';

setupNodeHarnessGlobals();

// The entities the fixtures use. The time node needs a date for its state.
const states = {
    'sensor.kitchen_temperature': entity(
        'sensor.kitchen_temperature',
        '2099-01-01T00:00:00Z',
    ),
    'calendar.family': entity('calendar.family', 'off'),
    'person.alex': entity('person.alex', 'home'),
    'zone.home': entity('zone.home', '1'),
};

// [fixture file, node id, constructor, config overrides]
const serverNodes: [string, string, any, Record<string, any>?][] = [
    ['action', 'action-empty', actionNode],
    ['action', 'action-targets', actionNode],
    ['api', 'api-default', apiNode],
    ['current-state', 'current-state-default', currentStateNode],
    [
        'device',
        'device-default',
        deviceNode,
        { event: { platform: 'device', type: 'turned_on' } },
    ],
    ['device', 'device-action', deviceNode],
    ['events-all', 'events-all-default', eventsAllNode],
    ['events-calendar', 'events-calendar-default', eventsCalendarNode],
    ['events-state', 'events-state-default', eventsStateNode],
    ['fire-event', 'fire-event-default', fireEventNode],
    ['get-entities', 'get-entities-default', getEntitiesNode],
    ['get-history', 'get-history-default', getHistoryNode],
    ['poll-state', 'poll-state-default', pollStateNode],
    ['render-template', 'render-template-default', renderTemplateNode],
    ['sentence', 'sentence-list', sentenceNode],
    ['sentence', 'sentence-list', sentenceNode, { mode: 'response' }],
    ['tag', 'tag-lists', tagNode],
    ['time', 'time-default', timeNode],
    ['trigger-state', 'trigger-state-default', triggerStateNode],
    [
        'trigger-state',
        'trigger-state-targets',
        triggerStateNode,
        // The fixture has an invalid regex for the editor, which is reported
        { entities: { entity: [], substring: ['kitchen'], regex: ['^door'] } },
    ],
    ['wait-until', 'wait-until-default', waitUntilNode],
    ['webhook', 'webhook-default', webhookNode],
    ['zone', 'zone-default', zoneNode],
];

// [fixture file, node id, constructor, entity config fixture, entity config id, entity config overrides]
const entityNodes: [
    string,
    string,
    any,
    string,
    string,
    Record<string, any>?,
][] = [
    [
        'sensor',
        'binary-sensor-default',
        binarySensorNode,
        'update-config',
        'update-config-entity',
        { entityType: 'binary_sensor' },
    ],
    ['button', 'button-default', buttonNode, 'button', 'button-entity'],
    ['number', 'number-default', numberNode, 'number', 'number-entity'],
    ['number', 'number-set', numberNode, 'number', 'number-entity'],
    ['select', 'select-default', selectNode, 'select', 'select-entity'],
    ['select', 'select-set', selectNode, 'select', 'select-entity'],
    [
        'sensor',
        'sensor-default',
        sensorNode,
        'update-config',
        'update-config-entity',
    ],
    ['switch', 'switch-default', switchNode, 'switch', 'switch-entity'],
    ['text', 'text-default', textNode, 'text', 'text-entity'],
    ['text', 'text-set', textNode, 'text', 'text-entity'],
    [
        'time-entity',
        'time-entity-default',
        timeEntityNode,
        'time-entity',
        'time-entity-entity',
    ],
    [
        'time-entity',
        'time-entity-set',
        timeEntityNode,
        'time-entity',
        'time-entity-entity',
    ],
    [
        'update-config',
        'update-config-default',
        updateConfigNode,
        'update-config',
        'update-config-entity',
    ],
];

// [fixture file, node id, constructor, config overrides, error]
const configErrors: [string, string, any, Record<string, any>, string][] = [
    [
        'events-state',
        'events-state-default',
        eventsStateNode,
        { entities: { entity: [], substring: [], regex: [] } },
        'An entity is required',
    ],
    [
        'poll-state',
        'poll-state-default',
        pollStateNode,
        { entityId: '' },
        'An entity ID is required',
    ],
];

afterEach(async () => {
    await closeAllNodes();
});

describe('node constructors', function () {
    describe.each(serverNodes)(
        '%s: %s %o',
        function (file, id, constructor, overrides = {}) {
            const config = () =>
                fixtureConfig(file, id, { server: SERVER_ID, ...overrides });

            it('builds and migrates the config', function () {
                createServer(states);
                const node = buildNode(constructor, config());

                expect(node.config.version).toBe(
                    getCurrentVersion(node.type as NodeType),
                );
                expect(node.error).not.toHaveBeenCalled();
            });

            it('throws without a server config node', function () {
                expect(() =>
                    buildNode(constructor, { ...config(), server: 'missing' }),
                ).toThrow('Invalid server config');
            });
        },
    );

    it.each(configErrors)(
        '%s: %s sets an error status and throws',
        function (file, id, constructor, overrides, error) {
            createServer(states);
            const node = new RuntimeNode();

            expect(() =>
                constructor.call(
                    node,
                    fixtureConfig(file, id, {
                        server: SERVER_ID,
                        ...overrides,
                    }),
                ),
            ).toThrow(error);
            expect(node.status).toHaveBeenCalledWith(
                expect.objectContaining({ fill: 'red', shape: 'ring' }),
            );
        },
    );

    it('sentence: throws for an unknown mode', function () {
        createServer(states);

        expect(() =>
            buildNode(
                sentenceNode,
                fixtureConfig('sentence', 'sentence-list', {
                    server: SERVER_ID,
                    mode: 'unknown',
                }),
            ),
        ).toThrow('Invalid mode');
    });

    it('device: throws for an unknown device type', function () {
        createServer(states);

        expect(() =>
            buildNode(
                deviceNode,
                fixtureConfig('device', 'device-default', {
                    server: SERVER_ID,
                    deviceType: 'unknown',
                }),
            ),
        ).toThrow(new ConfigError('Invalid device type: unknown'));
    });

    describe.each(entityNodes)(
        '%s: %s',
        function (
            file,
            id,
            constructor,
            entityFile,
            entityId,
            entityOverrides,
        ) {
            const config = () =>
                fixtureConfig(file, id, {
                    server: SERVER_ID,
                    entityConfig: entityId,
                });

            it('builds and migrates the config', function () {
                createServer(states);
                createEntityConfig(entityFile, entityId, entityOverrides);
                const node = buildNode(constructor, config());

                expect(node.config.version).toBe(
                    getCurrentVersion(node.type as NodeType),
                );
                expect(node.error).not.toHaveBeenCalled();
            });

            it('sets an error status and throws without an entity config node', function () {
                createServer(states);
                let node!: RuntimeNode;
                const build = () => {
                    node = new RuntimeNode();
                    constructor.call(node, config());
                };

                expect(build).toThrow('Invalid entity config');
                expect(node.status).toHaveBeenCalledWith({
                    fill: 'red',
                    shape: 'dot',
                    text: 'error',
                });
            });

            it('throws when the server config node of its entity config is gone', function () {
                createServer(states);
                createEntityConfig(entityFile, entityId, entityOverrides);
                removeNode(SERVER_ID);

                expect(() => buildNode(constructor, config())).toThrow(
                    'Invalid server config',
                );
            });
        },
    );
});
