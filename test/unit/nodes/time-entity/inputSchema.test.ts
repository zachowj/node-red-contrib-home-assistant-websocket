import { inputSchema } from '../../../../src/nodes/time-entity';
import { testSchema, testTypedInputTypes } from '../../../helpers/inputSchema';

const AVAILABLE = { available: 'true', availableType: 'bool' };

testSchema(
    'time entity',
    inputSchema,
    [
        ['string value', { ...AVAILABLE, value: '12:30:00', valueType: 'str' }],
        ['message value', { ...AVAILABLE, value: 'payload', valueType: 'msg' }],
    ],
    [
        ['missing value', { ...AVAILABLE, valueType: 'str' }],
        ['empty value', { ...AVAILABLE, value: '', valueType: 'str' }],
        ['numeric value', { ...AVAILABLE, value: 123, valueType: 'str' }],
        ['missing type', { ...AVAILABLE, value: '12:30' }],
        ['invalid type', { ...AVAILABLE, value: '12:30', valueType: 'num' }],
        [
            'missing available',
            { value: '12:30', valueType: 'str', availableType: 'bool' },
        ],
        [
            'invalid available type',
            {
                ...AVAILABLE,
                value: '12:30',
                valueType: 'str',
                availableType: 'str',
            },
        ],
        [
            'unknown field',
            { ...AVAILABLE, value: '12:30', valueType: 'str', extra: true },
        ],
    ],
);

testTypedInputTypes(
    'time entity',
    inputSchema,
    { ...AVAILABLE, value: 'x' },
    'valueType',
    ['msg', 'flow', 'global', 'jsonata', 'str'],
);

testTypedInputTypes(
    'time entity',
    inputSchema,
    { value: '12:30', valueType: 'str', available: 'true' },
    'availableType',
    ['msg', 'flow', 'global', 'jsonata', 'bool'],
);
