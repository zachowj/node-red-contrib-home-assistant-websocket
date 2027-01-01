import {
    NodeType,
    upgradeNode,
    upgradeNoticesOf,
} from '@ha-websocket/migrations';
import { expect, it } from 'vitest';

/** The notices of a stored node once it's upgraded. */
export const noticesOf = (node: Record<string, any>) =>
    upgradeNoticesOf(upgradeNode({ id: 'n', name: '', ...node }).node);

export const condition = (
    operator: string,
    value: string,
    valueType = 'str',
    extra: Record<string, unknown> = {},
) => ({
    condition: 'trigger_entity',
    state: 'new',
    property: 'state',
    operator,
    values: [{ value, valueType }],
    ...extra,
});
export const and = (...conditions: unknown[]) => ({
    condition: 'and',
    conditions,
});

/** For a node with conditions, at the version before its notices. */
export function itListsConditionDifferences(type: NodeType, version: number) {
    const node = (...conditions: unknown[]) => ({
        type,
        version,
        conditions: and(...conditions),
        entities: { entity: ['sensor.a'], substring: [], regex: [] },
    });

    it.each([
        ['is true', condition('is_true', '', 'str', { values: [] })],
        ['is false', condition('is_false', '', 'str', { values: [] })],
        [
            'is a msg value, on the entity ID',
            condition('is', 'x', 'msg', { property: 'entity_id' }),
        ],
        [
            'in a looked up value, on the entity ID',
            condition('in', 'x', 'flow', { property: 'entity_id' }),
        ],
        ['a number cast', condition('is', '1', 'num', { cast: 'number' })],
        [
            'a boolean cast',
            condition('is', 'true', 'bool', { cast: 'boolean' }),
        ],
        ['greater than text', condition('gt', 'b')],
        ['less than a msg value', condition('lt', 'x', 'msg')],
        ['is a flow value', condition('is', 'x', 'flow')],
        ['is not a JSONata value', condition('is_not', '1', 'jsonata')],
        ['in a list of numbers', condition('in', '1', 'num')],
        ['is an entity value', condition('is', 'attributes.x', 'entity')],
        ['not in a looked up value', condition('not_in', 'x', 'global')],
        ['an empty regex', condition('regex', '')],
        [
            'starts with on the entity ID with a number cast',
            condition('starts_with', 'a', 'str', {
                property: 'entity_id',
                cast: 'number',
            }),
        ],
        [
            'starts with on an attribute',
            condition('starts_with', 'a', 'str', {
                property: 'attributes.x',
            }),
        ],
        [
            'is not on an attribute, which can be missing',
            condition('is_not', 'a', 'str', { property: 'attributes.x' }),
        ],
        [
            'a negated condition',
            { condition: 'not', conditions: [condition('gt', 'a')] },
        ],
    ])('lists %s', (_, leaf) => {
        expect(noticesOf(node(leaf))).toEqual(['conditions']);
    });

    it.each([
        ['is text', condition('is', 'on')],
        ['is not text', condition('is_not', 'on')],
        ...['flow', 'global', 'jsonata', 'entity', 'prevEntity'].flatMap(
            (valueType) =>
                ['is', 'is_not'].map((operator): [string, object] => [
                    `${operator} a ${valueType} value, on the entity ID`,
                    condition(operator, 'x', valueType, {
                        property: 'entity_id',
                    }),
                ]),
        ),
        ['greater than a number', condition('gt', '1', 'num')],
        ['in typed text', condition('in', 'on')],
        ['starts with on the state', condition('starts_with', 'a')],
        [
            'starts with on the entity ID',
            condition('starts_with', 'a', 'str', { property: 'entity_id' }),
        ],
        ['a regex', condition('regex', '^a')],
        [
            'a disabled condition',
            condition('gt', 'a', 'str', { enabled: false }),
        ],
        ['a JSONata condition', { condition: 'jsonata', expression: '1' }],
    ])('lists none for %s', (_, leaf) => {
        expect(noticesOf(node(leaf))).toEqual([]);
    });

    it('lists none without conditions', () => {
        expect(noticesOf(node())).toEqual([]);
    });
}

/** For a node with a list of entities, at the version before its notices. */
export function itListsBlankEntities(type: NodeType, version: number) {
    const node = (entities: object) => ({
        type,
        version,
        entities: { entity: [], substring: [], regex: [], ...entities },
        conditions: and(),
        constraints: [],
        customOutputs: [],
    });

    it.each([
        { entity: [''] },
        { substring: [''] },
        { regex: [''] },
        { entity: ['sensor.a', null] },
    ])('lists %o', (entities) => {
        expect(noticesOf(node(entities))).toEqual(['blank-entity']);
    });

    it('lists none without entities', () => {
        expect(noticesOf({ type, version })).toEqual([]);
    });

    it('lists none for entries that are filled in, repeated or not', () => {
        expect(noticesOf(node({ entity: ['sensor.a', 'sensor.a'] }))).toEqual(
            [],
        );
    });
}
