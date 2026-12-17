import { inputSchema } from '../../../../src/nodes/update-config';
import { testSchema } from '../../../helpers/inputSchema';

testSchema(
    'update config',
    inputSchema,
    [
        ['id only', { id: 'entity' }],
        [
            'empty optional strings and options',
            {
                id: 'entity',
                name: '',
                icon: '',
                entityPicture: '',
                options: [],
            },
        ],
        ['string options', { id: 'entity', options: ['one', 'two'] }],
        [
            'number settings',
            {
                id: 'entity',
                minValue: -5,
                maxValue: 5.5,
                stepValue: 0.5,
                mode: 'slider',
                unitOfMeasurement: '°C',
            },
        ],
        ['a reset', { id: 'entity', reset: true }],
        ['only a minimum', { id: 'entity', minValue: 0 }],
        ['only a maximum', { id: 'entity', maxValue: 0 }],
    ],
    [
        ['missing id', {}],
        ['non-boolean reset', { id: 'entity', reset: 'true' }],
        ['empty id', { id: '' }],
        ['invalid name', { id: 'entity', name: null }],
        ['invalid icon', { id: 'entity', icon: 1 }],
        ['invalid picture', { id: 'entity', entityPicture: false }],
        ['non-array options', { id: 'entity', options: 'one' }],
        ['invalid option', { id: 'entity', options: ['one', 2] }],
        ['empty option', { id: 'entity', options: [''] }],
        ['numeric string minimum', { id: 'entity', minValue: '1' }],
        ['numeric string maximum', { id: 'entity', maxValue: '1' }],
        ['null minimum', { id: 'entity', minValue: null }],
        ['zero step', { id: 'entity', stepValue: 0 }],
        ['numeric string step', { id: 'entity', stepValue: '1' }],
        ['unknown mode', { id: 'entity', mode: 'dial' }],
        ['empty unit', { id: 'entity', unitOfMeasurement: '' }],
        ['unknown field', { id: 'entity', extra: true }],
    ],
);
