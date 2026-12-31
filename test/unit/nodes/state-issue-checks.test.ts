import { describe, expect, it } from 'vitest';

import getHistoryCheck from '../../../src/nodes/get-history/issue-check';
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
