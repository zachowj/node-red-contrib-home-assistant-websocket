import { readdirSync, readFileSync } from 'node:fs';

import { upgradeFlow } from '@ha-websocket/migrations';
import { describe, expect, it } from 'vitest';

const timeEntity = () => ({
    id: 'a1',
    type: 'ha-time-entity',
    version: 0,
    name: 'Alarm',
});

function upgrade(input: unknown) {
    const result = upgradeFlow(input);
    if ('error' in result) throw new Error(result.error);
    return result;
}

describe('upgradeFlow', function () {
    it('should migrate an older node and report it', function () {
        const { flow, report } = upgrade([timeEntity()]);

        expect(flow).toEqual([
            {
                id: 'a1',
                type: 'ha-time-entity',
                version: 1,
                name: 'Alarm',
                available: 'true',
                availableType: 'bool',
            },
        ]);
        expect(report).toEqual([
            {
                kind: 'migrated',
                id: 'a1',
                name: 'Alarm',
                version: { from: 0, to: 1 },
            },
        ]);
    });

    it('should not mutate the input, or share any of it with the result', function () {
        const input = [timeEntity(), { id: 'b1', type: 'debug', wires: [[]] }];
        const copy = structuredClone(input);

        const { flow } = upgrade(input);
        flow[1].wires[0].push('a1');

        expect(input).toEqual(copy);
    });

    it('should change nothing in a current flow', function () {
        const first = upgrade([timeEntity()]).flow;

        const { flow, report } = upgrade(first);

        expect(flow).toStrictEqual(first);
        expect(report).toEqual([]);
    });

    it('should leave a node from a newer release unchanged and warn', function () {
        const node = { ...timeEntity(), version: 99 };

        const { flow, report } = upgrade([node]);

        expect(flow).toStrictEqual([node]);
        expect(report).toEqual([
            {
                kind: 'skipped',
                id: 'a1',
                name: 'Alarm',
                version: { from: 99 },
                warning: 'newer-release',
            },
        ]);
    });

    it('should run every migration of a node with no version', function () {
        const { flow, report } = upgrade([
            { id: 'a1', type: 'ha-time-entity' },
        ]);

        expect(flow[0]).toMatchObject({ version: 1, availableType: 'bool' });
        expect(report).toEqual([
            { kind: 'migrated', id: 'a1', name: '', version: { to: 1 } },
        ]);
    });

    it('should leave unknown and non-Home Assistant nodes untouched', function () {
        const nodes = [
            { id: 't1', type: 'tab', label: 'Flow 1' },
            { id: 'i1', type: 'inject', version: 99 },
            { id: 'u1', type: 'constructor' },
        ];

        const { flow, report } = upgrade(nodes);

        expect(flow).toStrictEqual(nodes);
        expect(report).toEqual([]);
    });

    it('should report a failed migration and upgrade the rest', function () {
        // The version 4 migration splits `entityId`, which has to be a string
        const broken = {
            id: 'x1',
            type: 'api-call-service',
            version: 3,
            name: 'Lights',
            entityId: 5,
        };

        const { flow, report } = upgrade([broken, timeEntity()]);

        expect(flow[0]).toStrictEqual(broken);
        expect(flow[1]).toMatchObject({ version: 1 });
        expect(report).toEqual([
            {
                kind: 'failed',
                id: 'x1',
                name: 'Lights',
                version: { from: 3 },
                error: expect.stringContaining('split'),
            },
            expect.objectContaining({ kind: 'migrated', id: 'a1' }),
        ]);
    });

    it.each([
        ['a `flows.json` with a revision', { flows: [], rev: '1' }],
        ['a string', 'text'],
        ['null', null],
        ['an array with something other than nodes', [timeEntity(), 1]],
        ['an array of arrays', [[timeEntity()]]],
    ])('should report %s as an invalid flow', function (_, input) {
        expect(upgradeFlow(input)).toEqual({ error: 'invalid-flow' });
    });

    it('should return a single node as a flow', function () {
        const { flow } = upgrade(timeEntity());

        expect(flow).toEqual([expect.objectContaining({ version: 1 })]);
    });
});

const haEntity = (rest: Record<string, unknown> = {}) => ({
    id: 'e1',
    type: 'ha-entity',
    version: 3,
    z: 'tab1',
    name: 'Temp',
    server: 's1',
    entityType: 'sensor',
    config: [{ property: 'name', value: 'Temperature' }],
    state: 'payload.temp',
    stateType: 'msg',
    attributes: [{ property: 'unit', value: 'C', valueType: 'str' }],
    resend: true,
    outputLocation: 'result',
    outputLocationType: 'msg',
    inputOverride: 'merge',
    x: 10,
    y: 20,
    wires: [['d1']],
    ...rest,
});

describe('upgradeFlow ha-entity conversion', function () {
    it('should give the old id to an entity config and a new one to a sensor node', function () {
        const { flow, report } = upgrade([haEntity()]);
        const [node, entityConfig] = flow;

        expect(node.id).toMatch(/^[0-9a-f]{16}$/);
        expect(node).toEqual({
            id: node.id,
            type: 'ha-sensor',
            version: 2,
            mode: 'set',
            exposeAsEntityConfig: '',
            z: 'tab1',
            name: 'Temp',
            entityConfig: 'e1',
            inputs: 1,
            outputs: 1,
            state: 'payload.temp',
            stateType: 'msg',
            available: 'true',
            availableType: 'bool',
            attributes: [{ property: 'unit', value: 'C', valueType: 'str' }],
            inputOverride: 'merge',
            outputProperties: [
                {
                    property: 'result',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'data',
                },
            ],
            x: 10,
            y: 20,
            wires: [['d1']],
        });
        expect(entityConfig).toEqual({
            id: 'e1',
            type: 'ha-entity-config',
            version: 7,
            server: 's1',
            deviceConfig: '',
            name: 'sensor config for Temp',
            entityType: 'sensor',
            haConfig: [{ property: 'name', value: 'Temperature' }],
            resend: true,
            persistConfig: false,
        });
        expect(report).toEqual([
            {
                kind: 'converted',
                id: node.id,
                name: 'Temp',
                type: { from: 'ha-entity', to: 'ha-sensor' },
                warning: 'maybe-shared-entity',
            },
            {
                kind: 'added',
                id: 'e1',
                name: 'sensor config for Temp',
                type: { to: 'ha-entity-config' },
            },
        ]);
    });
});

describe('upgradeFlow references to a converted node', function () {
    it('should follow its new id', function () {
        const { flow } = upgrade([
            { id: 'i1', type: 'inject', wires: [['e1', 'd1'], ['e1']] },
            haEntity({ g: 'g1', wires: [['e1']] }),
            { id: 'g1', type: 'group', nodes: ['i1', 'e1'] },
            { id: 'st1', type: 'status', scope: ['e1', 'i1'], wires: [[]] },
            { id: 'ca1', type: 'catch', scope: ['e1'], wires: [[]] },
            { id: 'co1', type: 'complete', scope: ['e1'], wires: [[]] },
            { id: 'ca2', type: 'catch', scope: null, wires: [[]] },
            {
                id: 'sf1',
                type: 'subflow',
                in: [{ wires: [{ id: 'e1' }] }],
                out: [{ wires: [{ id: 'e1', port: 0 }] }],
                status: { wires: [{ id: 'e1', port: 0 }] },
            },
        ]);
        const byId = Object.fromEntries(flow.map((node) => [node.id, node]));
        const id = flow[1].id;

        expect(byId.i1.wires).toEqual([[id, 'd1'], [id]]);
        expect(byId[id].wires).toEqual([[id]]);
        expect(byId.g1.nodes).toEqual(['i1', id]);
        expect(byId.st1.scope).toEqual([id, 'i1']);
        expect(byId.ca1.scope).toEqual([id]);
        expect(byId.co1.scope).toEqual([id]);
        expect(byId.ca2.scope).toBeNull();
        expect(byId.sf1.in).toEqual([{ wires: [{ id }] }]);
        expect(byId.sf1.out).toEqual([{ wires: [{ id, port: 0 }] }]);
        expect(byId.sf1.status).toEqual({ wires: [{ id, port: 0 }] });
    });
});

describe('upgradeFlow converted nodes', function () {
    it('should become a binary sensor', function () {
        const { flow } = upgrade([haEntity({ entityType: 'binary_sensor' })]);

        expect(flow[0]).toMatchObject({
            type: 'ha-binary-sensor',
            version: 2,
            mode: 'set',
        });
        expect(flow[1]).toMatchObject({
            entityType: 'binary_sensor',
            name: 'binary sensor config for Temp',
        });
    });

    it('should become a switch, with its two outputs', function () {
        const { flow } = upgrade([
            haEntity({
                entityType: 'switch',
                outputOnStateChange: true,
                outputPayload: 'on',
                outputPayloadType: 'str',
                wires: [['d1'], ['d2']],
            }),
        ]);

        expect(flow[0]).toEqual({
            id: flow[0].id,
            type: 'ha-switch',
            version: 0,
            z: 'tab1',
            name: 'Temp',
            entityConfig: 'e1',
            inputs: 1,
            outputs: 2,
            outputOnStateChange: true,
            enableInput: true,
            outputProperties: [
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: 'on',
                    valueType: 'str',
                },
            ],
            x: 10,
            y: 20,
            wires: [['d1'], ['d2']],
        });
    });

    it('should become a switch that outputs nothing and only on input', function () {
        const { flow } = upgrade([
            haEntity({ entityType: 'switch', outputPayloadType: 'none' }),
        ]);

        expect(flow[0]).toMatchObject({
            outputOnStateChange: false,
            outputProperties: [],
        });
    });

    it('should keep a missing Input Override as `allow`', function () {
        const { flow } = upgrade([haEntity({ inputOverride: undefined })]);

        expect(flow[0].inputOverride).toBe('allow');
    });

    it.each([
        ['no output', 'none', []],
        [
            '`msg.payload` when unset, as `ha-entity` did',
            undefined,
            [
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'data',
                },
            ],
        ],
    ])('should write %s', function (_, outputLocationType, expected) {
        const { flow } = upgrade([
            haEntity({ outputLocationType, outputLocation: undefined }),
        ]);

        expect(flow[0].outputProperties).toEqual(expected);
    });

    it('should keep the editor properties', function () {
        const properties = {
            g: 'g1',
            d: true,
            l: false,
            icon: 'font-awesome/fa-bell',
            info: 'About this node',
        };

        const { flow } = upgrade([haEntity(properties)]);

        expect(flow[0]).toMatchObject(properties);
        expect(flow[1]).not.toHaveProperty('z');
        expect(flow[1]).not.toHaveProperty('g');
    });

    it('should give the same output for the same input', function () {
        expect(upgrade([haEntity()])).toStrictEqual(upgrade([haEntity()]));
    });

    it('should not derive an id that the flow already uses', function () {
        const taken = upgrade([haEntity()]).flow[0].id;

        const { flow } = upgrade([haEntity(), { id: taken, type: 'debug' }]);

        expect(flow[0].id).not.toBe(taken);
    });

    it('should change nothing when run again', function () {
        const first = upgrade([haEntity()]).flow;

        const { flow, report } = upgrade(first);

        expect(flow).toStrictEqual(first);
        expect(report).toEqual([]);
    });

    it('should warn that a node inside a subflow gets a new shared entity', function () {
        const { flow, report } = upgrade([
            { id: 'sf1', type: 'subflow' },
            haEntity({ z: 'sf1' }),
        ]);

        expect(flow[1].z).toBe('sf1');
        expect(flow[2]).not.toHaveProperty('z');
        expect(report[0]).toMatchObject({
            kind: 'converted',
            warning: 'shared-entity',
        });
    });

    it('should warn when a node may be inside a subflow that was not pasted', function () {
        const { report } = upgrade([haEntity({ z: 'sf1' })]);

        expect(report[0]).toMatchObject({ warning: 'maybe-shared-entity' });
    });

    it('should not warn about a node whose tab was pasted', function () {
        const { report } = upgrade([
            { id: 'tab1', type: 'tab' },
            haEntity({ z: 'tab1' }),
        ]);

        expect(report[0]).not.toHaveProperty('warning');
    });

    it.each([
        // The version 2 migration adds to `config`
        ['its migration', { version: 1, config: undefined }, 'push'],
        [
            'its conversion',
            { entityType: 'climate' },
            'Unsupported entity type: climate',
        ],
    ])(
        'should leave a node unchanged when %s fails',
        function (_, config, message) {
            const broken = haEntity(config);
            const input = [
                broken,
                { id: 'i1', type: 'inject', wires: [['e1']] },
            ];

            const { flow, report } = upgrade(input);

            expect(flow).toEqual(input);
            expect(report).toEqual([
                expect.objectContaining({
                    kind: 'failed',
                    id: 'e1',
                    error: expect.stringContaining(message),
                }),
            ]);
        },
    );

    it.each(['entity-switch', 'entity-wled-v0', 'entity-wled-v1'])(
        'should convert every `ha-entity` in %s',
        function (name) {
            const input = JSON.parse(
                readFileSync(
                    `test/unit/migrations/fixtures/${name}.json`,
                    'utf8',
                ),
            ) as { id: string; type: string }[];
            const entities = input.filter((node) => node.type === 'ha-entity');

            const { flow, report } = upgrade(input);

            expect(entities.length).toBeGreaterThan(0);
            expect(report.filter((entry) => entry.kind === 'failed')).toEqual(
                [],
            );
            expect(flow.filter((node) => node.type === 'ha-entity')).toEqual(
                [],
            );
            expect(flow).toHaveLength(input.length + entities.length);
            for (const { id } of entities) {
                const config = flow.find((node) => node.id === id);
                expect(config?.type).toBe('ha-entity-config');
                expect(
                    flow.filter((node) => node.entityConfig === id),
                ).toHaveLength(1);
            }
        },
    );
});

describe('published examples', function () {
    it('should not use the retired Entity node', function () {
        const retired = readdirSync('examples', {
            recursive: true,
            encoding: 'utf8',
        }).filter(
            (file) =>
                file.endsWith('.json') &&
                /"type":\s*"ha-entity"/.test(
                    readFileSync(`examples/${file}`, 'utf8'),
                ),
        );

        expect(retired).toEqual([]);
    });
});

const exposed = (rest: Record<string, unknown> = {}) => ({
    id: 'c1',
    type: 'server-state-changed',
    version: 4,
    z: 'tab1',
    name: 'Door',
    server: 's1',
    exposeToHomeAssistant: true,
    haConfig: [{ property: 'name', value: 'Front door' }],
    wires: [['d1'], []],
    ...rest,
});

describe('upgradeFlow exposed event node conversion', function () {
    it('should give the old id to an entity config and a new one to the node', function () {
        const { flow, report } = upgrade([
            exposed(),
            { id: 'i1', type: 'inject', wires: [['c1']] },
        ]);
        const [node, inject, entityConfig] = flow;

        expect(node.id).toMatch(/^[0-9a-f]{16}$/);
        expect(node).toMatchObject({
            type: 'server-state-changed',
            exposeAsEntityConfig: 'c1',
            z: 'tab1',
            name: 'Door',
            wires: [['d1'], []],
        });
        expect(node.version).toBeGreaterThan(4);
        expect(node).not.toHaveProperty('haConfig');
        expect(node).not.toHaveProperty('exposeToHomeAssistant');
        expect(inject.wires).toEqual([[node.id]]);
        expect(entityConfig).toEqual({
            id: 'c1',
            type: 'ha-entity-config',
            version: 7,
            server: 's1',
            deviceConfig: '',
            name: 'exposed as for Door',
            entityType: 'switch',
            haConfig: [{ property: 'name', value: 'Front door' }],
            resend: false,
            persistConfig: false,
        });
        expect(report).toEqual([
            {
                kind: 'converted',
                id: node.id,
                name: 'Door',
                version: { from: 4, to: node.version },
                warning: 'maybe-shared-entity',
            },
            {
                kind: 'added',
                id: 'c1',
                name: 'exposed as for Door',
                type: { to: 'ha-entity-config' },
            },
        ]);
    });

    it.each([
        ['ha-device', 0],
        ['server-events', 2],
        ['server-state-changed', 4],
        ['poll-state', 2],
        ['ha-tag', 1],
        ['ha-time', 2],
        ['ha-zone', 0],
    ])(
        'should expose a %s node through an entity config',
        function (type, version) {
            const { flow, report } = upgrade([exposed({ type, version })]);

            expect(report.map((entry) => entry.kind)).toEqual([
                'converted',
                'added',
            ]);
            expect(flow[0]).toMatchObject({ type, exposeAsEntityConfig: 'c1' });
            expect(flow[1]).toMatchObject({
                id: 'c1',
                type: 'ha-entity-config',
            });
        },
    );

    it('should give an old device node an entity config without the expose flag', function () {
        const { flow } = upgrade([
            exposed({
                type: 'ha-device',
                version: 0,
                exposeToHomeAssistant: undefined,
            }),
        ]);

        expect(flow[0].exposeAsEntityConfig).toBe('c1');
        expect(flow).toHaveLength(2);
    });

    it.each([
        ['a node that is not exposed', { exposeToHomeAssistant: false }],
        [
            'a current device node that is not exposed',
            {
                type: 'ha-device',
                version: 1,
                exposeToHomeAssistant: undefined,
            },
        ],
    ])('should only migrate %s', function (_, config) {
        const { flow, report } = upgrade([exposed(config)]);

        expect(flow).toHaveLength(1);
        expect(flow[0].id).toBe('c1');
        expect(report.filter((entry) => entry.kind !== 'migrated')).toEqual([]);
    });

    it('should leave a current node with leftover expose settings unchanged', function () {
        const current = upgrade([exposed()]).flow[0];
        const node = {
            ...current,
            exposeAsEntityConfig: 'other',
            exposeToHomeAssistant: true,
            haConfig: [],
        };

        const { flow, report } = upgrade([node]);

        expect(flow).toStrictEqual([node]);
        expect(report).toEqual([]);
    });

    it('should change nothing when run again', function () {
        const first = upgrade([exposed()]).flow;

        const { flow, report } = upgrade(first);

        expect(flow).toStrictEqual(first);
        expect(report).toEqual([]);
    });

    it('should warn that a node inside a subflow gets a new shared entity', function () {
        const { report } = upgrade([
            { id: 'sf1', type: 'subflow' },
            exposed({ z: 'sf1' }),
        ]);

        expect(report[0]).toMatchObject({
            kind: 'converted',
            warning: 'shared-entity',
        });
    });
});
