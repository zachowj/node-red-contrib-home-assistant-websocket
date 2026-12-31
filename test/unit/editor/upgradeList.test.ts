import { describe, expect, it } from 'vitest';

import { NodeType } from '../../../src/const';
import {
    getConversion,
    getsNotice,
    groupUpgradeNodes,
    UpgradeListEntry,
} from '../../../src/editor/upgradeList';

describe('getConversion', () => {
    const entity = (entityType: string) => ({
        id: 'e1',
        type: NodeType.Entity,
        version: 3,
        config: [],
        entityType,
    });
    const exposed = {
        id: 'c1',
        type: NodeType.EventsState,
        version: 4,
        exposeToHomeAssistant: true,
        haConfig: [],
    };

    it.each([
        ['sensor', NodeType.Sensor],
        ['binary_sensor', NodeType.BinarySensor],
        ['switch', NodeType.Switch],
    ])('names what a %s entity node becomes', (entityType, expected) => {
        expect(getConversion(entity(entityType))).toBe(expected);
    });

    it('says that an exposed event node gets an entity config', () => {
        expect(getConversion(exposed)).toBe(NodeType.EntityConfig);
    });

    it.each([
        ['only bumps its version', { ...exposed, haConfig: undefined }],
        ['is from a newer release', { ...exposed, version: 99 }],
        ['would fail to upgrade', entity('climate')],
    ])('names no conversion for a node that %s', (_, node) => {
        expect(getConversion(node)).toBeUndefined();
    });
});

describe('getsNotice', () => {
    const eventsAll = (eventType: string) => ({
        id: 'a',
        type: NodeType.EventsAll,
        version: 3,
        eventType,
    });

    it('marks only a node the upgrade gives a notice', () => {
        expect(getsNotice(eventsAll(''))).toBe(true);
        expect(getsNotice(eventsAll('state_changed'))).toBe(false);
    });
});

describe('groupUpgradeNodes', () => {
    const node = (id: string, flowId?: string): UpgradeListEntry => ({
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
