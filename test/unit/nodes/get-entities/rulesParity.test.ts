// TODO: Remove with the rules evaluation, once saved rules are conditions.
// Saved rules are evaluated rule by rule, msg.payload.rules as conditions:
// any difference in what they find, or how they fail, is a bug
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { PropertySelectorType } from '../../../../src/common/const';
import upgradeNotices from '../../../../src/common/services/UpgradeNotices';
import { ComparatorType, TypedInputTypes } from '../../../../src/const';
import { RED } from '../../../../src/globals';
import { entity } from '../../../helpers/controllerTestUtils';
import { createGetEntities, ids } from '../../../helpers/getEntitiesHarness';
import { setupOutputPropertiesRed } from '../../../helpers/outputPropertiesHarness';

const T = TypedInputTypes;
const P = PropertySelectorType;

interface LooseRule {
    condition?: string;
    property?: string;
    logic?: string;
    value?: string;
    valueType?: string;
}

// Every comparator, whether or not the editor offers it for the kind of rule
const logics = [...Object.values(ComparatorType), '', undefined];

const values: [value: string | undefined, valueType: string | undefined][] = [
    [undefined, undefined],
    ['', T.String],
    ['   ', T.String],
    ['on', T.String],
    ['on, off', T.String],
    ['Kitchen', T.String],
    ['4', T.Number],
    ['true', T.Boolean],
    ['', 'habool'],
    ['^O', 're'],
    ['topic', T.Message],
    // Its parent isn't set, which Node-RED throws on
    ['a.b', T.Message],
    ['groupId', T.Message],
    ['groupIds', T.Message],
    ['x', T.Flow],
    ['x', T.Global],
    ['"group.lights"', T.JSONata],
    ['$entity().state = "on"', T.JSONata],
    ['$error("boom")', T.JSONata],
    ['(', T.JSONata],
    ['attributes.group', T.Entity],
    ['state', 'prevEntity'],
];

const stateProperties = [
    'state',
    'entity_id',
    'attributes.brightness',
    'attributes.nothing',
    'attributes.list',
    'attributes.group',
    'attributes.missing',
    'attributes["brightness"]',
    '',
    undefined,
];

const registryProperties: Partial<Record<string, (string | undefined)[]>> = {
    [P.Device]: ['name', 'name_by_user', 'manufacturer', 'nope', undefined],
    [P.Area]: ['name', 'aliases', 'area_id', 'nope', undefined],
    [P.Floor]: ['name', 'aliases', 'level', 'nope'],
    [P.Label]: ['name', 'label_id', 'description', undefined],
};

const payload = {
    groupId: 'group.lights',
    groupIds: ['group.lights'],
};

// One node for every run: Vitest keeps every mock a new node would make
function createSearch() {
    const { node, websocket } = createGetEntities({ outputEmptyResults: true });
    const states = websocket.getStates() as Record<string, any>;
    states['light.kitchen'].attributes.group = 'group.lights';
    states['light.kitchen'].attributes.nothing = null;
    states['light.bedroom'].attributes.list = ['on', 4, 'Kitchen'];
    states['group.lights'] = entity('group.lights', 'on', {
        entity_id: ['light.kitchen', 'light.bedroom'],
    });
    const [handler] = node.listeners('input') as ((
        ...args: unknown[]
    ) => Promise<void>)[];

    return async (rules: LooseRule[], fromMessage: boolean) => {
        node.config.rules = fromMessage ? [] : structuredClone(rules);
        const message = {
            topic: 'on',
            payload: fromMessage
                ? { ...payload, rules: structuredClone(rules) }
                : { ...payload },
        };
        let result = '';
        await handler(
            message,
            (sent: { payload: { entity_id: string }[] }) => {
                result = ids(sent.payload).join();
            },
            (error?: Error) => {
                if (error) result = `error: ${error.message}`;
            },
        );
        return result;
    };
}

async function differences(ruleSets: LooseRule[][]) {
    const run = createSearch();
    const found = [];
    for (const rules of ruleSets) {
        const saved = await run(rules, false);
        const sent = await run(rules, true);
        // The mocks keep every call, which runs out of memory
        vi.clearAllMocks();
        if (saved !== sent) found.push({ rules, saved, sent });
    }
    return { count: found.length, first: found.slice(0, 5) };
}

const rulesOf = (condition: string | undefined, properties: unknown[]) =>
    properties.flatMap((property) =>
        logics.flatMap((logic) =>
            values.map(([value, valueType]) => [
                {
                    condition,
                    property: property as string | undefined,
                    logic,
                    value,
                    valueType,
                },
            ]),
        ),
    );

// Reproducible picks, so a failure can be run again
function picker(seed: number) {
    return <T>(items: T[]): T => {
        seed = (seed * 48271) % 2147483647;
        return items[seed % items.length];
    };
}

describe('get entities msg.payload.rules finds what saved rules do', function () {
    beforeAll(function () {
        setupOutputPropertiesRed();
        vi.mocked(RED._).mockImplementation((key: string) => key);
        // As Node-RED, unlike the harness's `selectn`
        RED.util.getMessageProperty = (message: any, property: string) =>
            property.split('.').reduce((value, key) => value[key], message);
        vi.spyOn(upgradeNotices, 'recordInput').mockResolvedValue();
    });

    it.each([P.State, undefined])(
        'for a state rule with condition %s',
        async function (condition) {
            expect(
                await differences(rulesOf(condition, stateProperties)),
            ).toEqual({ count: 0, first: [] });
        },
        120_000,
    );

    it.each([P.Device, P.Area, P.Floor, P.Label])(
        'for a %s rule',
        async function (condition) {
            expect(
                await differences(
                    rulesOf(condition, registryProperties[condition]!),
                ),
            ).toEqual({ count: 0, first: [] });
        },
        120_000,
    );

    it('for a rule of no known kind', async function () {
        expect(await differences(rulesOf('', ['state']))).toEqual({
            count: 0,
            first: [],
        });
    });

    it('for several rules at once', async function () {
        const pick = picker(1);
        // Rules that often pass, so the ones after them are reached, and rules
        // that fail or throw, so the order they are tested in shows
        const pool: LooseRule[] = [
            ...[P.State, P.Device, P.Area, P.Floor, P.Label].flatMap(
                (condition) => {
                    const property = condition === P.State ? 'state' : 'name';
                    return [
                        { condition, property, logic: 'is_not', value: 'no' },
                        { condition, property, logic: 'is', value: 'Kitchen' },
                        {
                            condition,
                            property,
                            logic: 'is',
                            value: '$error("boom")',
                            valueType: T.JSONata,
                        },
                    ];
                },
            ),
            { condition: P.State, logic: 'jsonata', value: '' },
            { condition: P.State, logic: 'jsonata', value: 'false' },
            { condition: P.State, logic: 'jsonata', value: '$error("no")' },
            { condition: P.State, logic: 'jsonata', value: 'topic = "on"' },
            {
                condition: P.State,
                property: 'entity_id',
                logic: 'in_group',
                value: 'group.lights',
            },
            { condition: P.Device, property: 'name', logic: 'lt', value: '1' },
            { condition: '', property: 'name', logic: 'is', value: 'x' },
        ];
        const ruleSets = Array.from({ length: 1500 }, () =>
            Array.from({ length: pick([0, 2, 3, 4]) }, () => pick(pool)),
        );

        expect(await differences(ruleSets)).toEqual({ count: 0, first: [] });
    }, 120_000);
});
