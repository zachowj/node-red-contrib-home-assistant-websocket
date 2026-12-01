import { inputSchema } from '../../../../src/nodes/number';
import { testSchema, testTypedInputTypes } from '../../../helpers/inputSchema';

const AVAILABLE = { available: 'true', availableType: 'bool' };

testSchema(
    'number',
    inputSchema,
    [
        ['string value', { ...AVAILABLE, value: 'hello', valueType: 'num' }],
        ['number value', { ...AVAILABLE, value: 0, valueType: 'msg' }],
    ],
    [
        ['missing value', { ...AVAILABLE, valueType: 'num' }],
        ['empty value', { ...AVAILABLE, value: '', valueType: 'num' }],
        ['null value', { ...AVAILABLE, value: null, valueType: 'num' }],
        ['boolean value', { ...AVAILABLE, value: true, valueType: 'num' }],
        ['missing type', { ...AVAILABLE, value: 1 }],
        ['invalid type', { ...AVAILABLE, value: 1, valueType: 'bool' }],
        [
            'missing available',
            { value: 1, valueType: 'num', availableType: 'bool' },
        ],
        [
            'invalid available type',
            { ...AVAILABLE, value: 1, valueType: 'num', availableType: 'str' },
        ],
        [
            'unknown field',
            { ...AVAILABLE, value: 1, valueType: 'num', extra: true },
        ],
    ],
);

testTypedInputTypes(
    'number',
    inputSchema,
    { ...AVAILABLE, value: 1 },
    'valueType',
    ['msg', 'flow', 'global', 'jsonata', 'num'],
);

testTypedInputTypes(
    'number',
    inputSchema,
    { value: 1, valueType: 'num', available: 'true' },
    'availableType',
    ['msg', 'flow', 'global', 'jsonata', 'bool'],
);
