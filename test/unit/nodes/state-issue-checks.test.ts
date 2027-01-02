import { describe, expect, it } from 'vitest';

import currentStateCheck from '../../../src/nodes/current-state/issue-check';
import eventsStateCheck from '../../../src/nodes/events-state/issue-check';
import getEntitiesCheck from '../../../src/nodes/get-entities/issue-check';
import getHistoryCheck from '../../../src/nodes/get-history/issue-check';
import pollStateCheck from '../../../src/nodes/poll-state/issue-check';
import waitUntilCheck from '../../../src/nodes/wait-until/issue-check';
import zoneCheck from '../../../src/nodes/zone/issue-check';

describe('get-history references', () => {
    const check = (entityIdType: string) =>
        getHistoryCheck({ entityIdType, entityId: 'light.a' } as any);

    it('names the entity it matches exactly', () => {
        expect(check('equals')).toEqual({
            references: [{ kind: 'entity', ids: 'light.a' }],
        });
    });

    it.each(['includes', 'startsWith', 'regex'])(
        'names nothing when it matches by %s',
        (entityIdType) => {
            expect(check(entityIdType)).toEqual({});
        },
    );
});

describe('zone references', () => {
    it('names its zones apart from its entities', () => {
        expect(
            zoneCheck({
                entities: ['person.a'],
                zones: ['zone.home'],
            } as any),
        ).toEqual({
            references: [
                { kind: 'entity', ids: ['person.a'] },
                { kind: 'entity', ids: ['zone.home'], role: 'zone' },
            ],
        });
    });
});

describe('condition entity references', () => {
    const on = (entity: string, extra = {}) => ({
        condition: 'entity',
        entity,
        property: 'state',
        operator: 'is',
        ...extra,
    });
    const group = (conditions: unknown[], extra = {}) => ({
        condition: 'and',
        conditions,
        ...extra,
    });
    const conditions = group([
        on('light.condition'),
        group([on('light.nested')], { condition: 'or' }),
        on('light.disabled', { enabled: false }),
        group([on('light.in_disabled_group')], { enabled: false }),
        { condition: 'trigger', property: 'state', operator: 'is' },
    ]);

    it.each([
        ['events: state', eventsStateCheck],
        ['wait until', waitUntilCheck],
    ])(
        '%s names nothing without entities or conditions',
        (_, check: (config: any) => unknown) => {
            expect(check({})).toEqual({
                references: [{ kind: 'entity', ids: [] }],
            });
        },
    );

    it.each([
        ['events: state', eventsStateCheck],
        ['wait until', waitUntilCheck],
    ])(
        '%s names an unmigrated string of an entity whole',
        (_, check: (config: any) => unknown) => {
            expect(check({ entities: { entity: 'light.node' } })).toEqual({
                references: [{ kind: 'entity', ids: ['light.node'] }],
            });
        },
    );

    it('get entities names those of its enabled conditions', () => {
        expect(getEntitiesCheck({ conditions } as any)).toEqual({
            references: [
                { kind: 'entity', ids: ['light.condition', 'light.nested'] },
            ],
        });
    });

    it.each([
        ['current state', currentStateCheck, { entity_id: 'light.node' }],
        ['poll state', pollStateCheck, { entityId: 'light.node' }],
        [
            'events: state',
            eventsStateCheck,
            { entities: { entity: ['light.node'] } },
        ],
        [
            'wait until',
            waitUntilCheck,
            { entities: { entity: ['light.node'] } },
        ],
    ])(
        '%s names its entities and those of its enabled conditions',
        (_, check: (config: any) => unknown, config) => {
            expect(check({ ...config, conditions })).toEqual({
                references: [
                    {
                        kind: 'entity',
                        ids: ['light.node', 'light.condition', 'light.nested'],
                    },
                ],
            });
        },
    );
});
