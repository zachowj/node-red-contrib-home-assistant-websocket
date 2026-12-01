import { inputSchema } from '../../../../src/nodes/text';
import { testSchema, testTypedInputTypes } from '../../../helpers/inputSchema';

const AVAILABLE = { available: 'true', availableType: 'bool' };

testSchema(
    'text',
    inputSchema,
    [
        ['string value', { ...AVAILABLE, value: 'hello', valueType: 'str' }],
        ['number value', { ...AVAILABLE, value: 0, valueType: 'msg' }],
    ],
    [
        ['missing value', { ...AVAILABLE, valueType: 'str' }],
        ['empty value', { ...AVAILABLE, value: '', valueType: 'str' }],
        ['null value', { ...AVAILABLE, value: null, valueType: 'str' }],
        ['boolean value', { ...AVAILABLE, value: true, valueType: 'str' }],
        ['missing type', { ...AVAILABLE, value: 1 }],
        ['invalid type', { ...AVAILABLE, value: 1, valueType: 'bool' }],
        [
            'missing available',
            { value: 'x', valueType: 'str', availableType: 'bool' },
        ],
        [
            'invalid available type',
            {
                ...AVAILABLE,
                value: 'x',
                valueType: 'str',
                availableType: 'str',
            },
        ],
        [
            'unknown field',
            { ...AVAILABLE, value: 1, valueType: 'str', extra: true },
        ],
    ],
);

testTypedInputTypes(
    'text',
    inputSchema,
    { ...AVAILABLE, value: 'x' },
    'valueType',
    ['msg', 'flow', 'global', 'jsonata', 'str'],
);

testTypedInputTypes(
    'text',
    inputSchema,
    { value: 'x', valueType: 'str', available: 'true' },
    'availableType',
    ['msg', 'flow', 'global', 'jsonata', 'bool'],
);
