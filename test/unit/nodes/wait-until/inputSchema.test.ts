import { expect, it } from 'vitest';

import InputService from '../../../../src/common/services/InputService';
import { TimeUnit } from '../../../../src/const';
import { defaultInputSchema } from '../../../../src/nodes/wait-until';
import { resetSchema } from '../../../../src/nodes/wait-until/WaitUntilController';
import { testSchema } from '../../../helpers/inputSchema';

testSchema(
    'wait until',
    defaultInputSchema,
    [
        ['missing optional fields', {}],
        [
            'entity selector',
            { entities: { entity: ['light.a'], substring: [], regex: [] } },
        ],
        ['substring selector', { entities: { substring: ['light'] } }],
        ['regex selector', { entities: { regex: ['^light'] } }],
        [
            'blank and unset entries',
            {
                entities: {
                    entity: ['', 'light.a'],
                    substring: [undefined],
                    regex: [null],
                },
            },
        ],
        [
            'options and unknown top-level field',
            {
                conditions: [],
                timeout: '',
                timeoutUnits: 'seconds',
                checkCurrentState: 'true',
                extra: true,
            },
        ],
        ['numeric timeout', { timeout: 5 }],
        ['old entity ID', { entityId: 'light.a', entityIdFilterType: 'exact' }],
        [
            'old comparison',
            {
                property: 'state',
                comparator: 'is',
                value: 0,
                valueType: 'num',
            },
        ],
    ],
    [
        [
            'empty selectors',
            { entities: { entity: [], substring: [], regex: [] } },
        ],
        ['empty selector object', { entities: {} }],
        ['invalid selector item', { entities: { entity: [1] } }],
        ['unknown selector', { entities: { entity: ['light.a'], other: [] } }],
        ['invalid timeout', { timeout: {} }],
        ['invalid timeout unit', { timeoutUnits: 'weeks' }],
        ['invalid check current state', { checkCurrentState: 'yes' }],
        ['unknown filter type', { entityIdFilterType: 'other' }],
        ['unknown comparator', { comparator: 'does_not_cont' }],
        ['invalid value', { value: {} }],
    ],
);

testSchema(
    'wait until reset message',
    resetSchema,
    [
        ['null reset', { reset: null }],
        ['false reset and other fields', { reset: false, payload: 'x' }],
        ['object reset', { reset: {} }],
    ],
    [
        ['missing reset', { payload: 'x' }],
        ['undefined reset', { reset: undefined }],
    ],
);

it.each(Object.values(TimeUnit))(
    'accepts wait-until time unit %s',
    function (timeoutUnits) {
        expect(
            InputService.validateSchema(defaultInputSchema, { timeoutUnits }),
        ).toBe(true);
    },
);

it('preserves the custom error for empty wait-until selectors', function () {
    expect(() =>
        InputService.validateSchema(defaultInputSchema, { entities: {} }),
    ).toThrow('ha-wait-until.error.no_entities_provided');
});
