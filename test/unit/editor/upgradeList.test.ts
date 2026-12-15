import { describe, expect, it } from 'vitest';

import { NodeType } from '../../../src/const';
import {
    getConversion,
    groupUpgradeNodes,
    UpgradeNode,
} from '../../../src/editor/upgradeList';

describe('getConversion', () => {
    it.each([
        ['sensor', NodeType.Sensor],
        ['binary_sensor', NodeType.BinarySensor],
        ['switch', NodeType.Switch],
    ])('converts a %s entity node', (entityType, expected) => {
        expect(getConversion({ type: NodeType.Entity, entityType })).toBe(
            expected,
        );
    });

    it('gives an exposed event node an entity config', () => {
        expect(
            getConversion({
                type: NodeType.EventsState,
                exposeToHomeAssistant: true,
                haConfig: [],
            }),
        ).toBe(NodeType.EntityConfig);
    });

    it('gives an old device node an entity config', () => {
        expect(
            getConversion({
                type: NodeType.Device,
                version: 0,
                haConfig: [],
            }),
        ).toBe(NodeType.EntityConfig);
    });

    it.each([
        { type: NodeType.EventsState, haConfig: [] },
        { type: NodeType.Device, version: 1, haConfig: [] },
        { type: NodeType.EventsState, exposeToHomeAssistant: true },
        { type: NodeType.Action, exposeToHomeAssistant: true, haConfig: [] },
    ])('only bumps the version of $type', (node) => {
        expect(getConversion(node)).toBeUndefined();
    });
});

describe('groupUpgradeNodes', () => {
    const node = (id: string, flowId?: string): UpgradeNode => ({
        id,
        label: id,
        typeLabel: 'action',
        flowId,
    });

    it('groups by flow in flow order, with config nodes last', () => {
        const groups = groupUpgradeNodes(
            [node('server'), node('b', 'two'), node('a', 'one')],
            [
                { id: 'one', label: 'Flow 1' },
                { id: 'empty', label: 'Empty flow' },
                { id: 'two', label: 'Flow 2' },
            ],
        );

        expect(
            groups.map(({ heading, nodes }) => [
                heading,
                nodes.map(({ id }) => id),
            ]),
        ).toEqual([
            ['Flow 1', ['a']],
            ['Flow 2', ['b']],
            [undefined, ['server']],
        ]);
    });
});
