import { describe, expect, it } from 'vitest';
import { mock } from 'vitest-mock-extended';

import { createControllerDependencies } from '../../src/common/controllers/helpers';
import ComparatorService from '../../src/common/services/ComparatorService';
import Status from '../../src/common/status/Status';
import GetEntitiesController from '../../src/nodes/get-entities/GetEntitiesController';
import { setupControllerTestHarnessGlobals } from '../helpers/controllerTestHarness';
import {
    entity,
    FakeNode,
    inputService,
    seed,
    sendInput,
} from '../helpers/controllerTestUtils';

setupControllerTestHarnessGlobals();

describe('get-entities label filters', function () {
    it('excludes entities matching a negative label condition', async function () {
        const { homeAssistant, websocket } = seed({
            'light.solar_outdoor': entity('light.solar_outdoor', 'on'),
            'light.solar_indoor': entity('light.solar_indoor', 'on'),
        });
        websocket.labels = [
            {
                label_id: 'solar',
                name: 'solar',
                color: null,
                description: null,
                icon: null,
            },
            {
                label_id: 'outdoor',
                name: 'outdoor',
                color: null,
                description: null,
                icon: null,
            },
        ];
        websocket.entities = new Map([
            [
                'light.solar_outdoor',
                {
                    entity_id: 'light.solar_outdoor',
                    labels: ['solar', 'outdoor'],
                } as never,
            ],
            [
                'light.solar_indoor',
                { entity_id: 'light.solar_indoor', labels: ['solar'] } as never,
            ],
        ]);
        const label = (operator: 'is' | 'is_not', value: string) => ({
            condition: 'label' as const,
            property: 'name',
            operator,
            values: [{ value, valueType: 'str' as const }],
        });
        const node = new FakeNode({
            conditions: {
                condition: 'and',
                conditions: [label('is', 'solar'), label('is_not', 'outdoor')],
            },
        });
        // eslint-disable-next-line no-new
        new GetEntitiesController({
            node: node as any,
            status: mock<Status>(),
            inputService: inputService({
                rules: { value: undefined },
                outputType: { value: 'array' },
                outputEmptyResults: { value: true },
                outputLocationType: { value: 'msg' },
                outputLocation: { value: 'payload' },
                outputResultsCount: { value: 1 },
                conditions: { value: undefined },
            }),
            comparatorService: mock<ComparatorService>(),
            ...createControllerDependencies(node as any, homeAssistant),
        });

        const { send } = await sendInput(node, { payload: {} });

        expect(send.mock.calls[0][0].payload).toEqual([
            expect.objectContaining({ entity_id: 'light.solar_indoor' }),
        ]);
    });
});
