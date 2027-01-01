// The claims behind listing no upgrade notice: the comparison before the
// upgrade and the one of conditions give the same result
import { describe, expect, it } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { operators } from '../../../../src/common/conditions/operators';
import ComparatorService from '../../../../src/common/services/ComparatorService';
import JSONataService from '../../../../src/common/services/JSONataService';
import NodeRedContextService from '../../../../src/common/services/NodeRedContextService';
import TransformState from '../../../../src/common/TransformState';
import HomeAssistant from '../../../../src/homeAssistant/HomeAssistant';

const entityIds = ['light.kitchen', 'sensor.light'];

/** The old result, with a value looked up in the flow context. */
const before = (operator: string, value: unknown, actual: string) => {
    const nodeRedContextService = mock<NodeRedContextService>();
    nodeRedContextService.get.mockReturnValue(value);

    return new ComparatorService({
        nodeRedContextService,
        homeAssistant: mock<HomeAssistant>(),
        jsonataService: mock<JSONataService>(),
        transformState: new TransformState(),
    }).getComparatorResult(operator, 'x', actual, 'flow');
};

describe('Comparisons of the entity ID, before and after the upgrade', () => {
    it.each(['light.', 'light.kitchen', 'LIGHT.', 'kitchen', 'light.*', '', 5])(
        'agree on starts with %o',
        async (value) => {
            for (const entityId of entityIds) {
                expect(
                    operators.starts_with(entityId, [value], []),
                ).toStrictEqual(await before('starts_with', value, entityId));
            }
        },
    );

    it.each([
        'light.kitchen',
        'LIGHT.KITCHEN',
        '',
        5,
        0,
        true,
        null,
        undefined,
        ['light.kitchen'],
        { entity_id: 'light.kitchen' },
    ])('agree on is and is not %o', async (value) => {
        for (const entityId of entityIds) {
            for (const operator of ['is', 'is_not'] as const) {
                expect(operators[operator](entityId, [value], [])).toBe(
                    await before(operator, value, entityId),
                );
            }
        }
    });
});
