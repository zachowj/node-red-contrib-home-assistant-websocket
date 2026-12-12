import { describe, expect, it } from 'vitest';

import { filterItems } from './filter-items.js';

const items = [
    { value: 'light.kitchen', label: 'Kitchen Light' },
    { value: 'sensor.kitchen_temp', label: 'Temperature' },
    { value: 'switch.pump', label: 'Pump', description: 'Garden shed' },
    { value: 'lock.front_door', label: 'Front Door' },
];
const found = (query: string) => filterItems(items, query).map((i) => i.value);

describe('filterItems', () => {
    it('returns every item for a blank query', () => {
        expect(found('  ')).toEqual(items.map((i) => i.value));
    });

    it('matches label, id and description, ignoring case', () => {
        expect(found('TEMPERATURE')).toEqual(['sensor.kitchen_temp']);
        expect(found('switch.')).toEqual(['switch.pump']);
        expect(found('shed')).toEqual(['switch.pump']);
    });

    it('needs every word to match something', () => {
        expect(found('kitchen temp')).toEqual(['sensor.kitchen_temp']);
        expect(found('kitchen pump')).toEqual([]);
    });

    it('ranks a prefix above a substring above scattered letters', () => {
        const ranked = filterItems(
            [
                { value: 'c', label: 'l-a-m-p' },
                { value: 'b', label: 'a lamp' },
                { value: 'a', label: 'lamp' },
            ],
            'lamp',
        );
        expect(ranked.map((i) => i.value)).toEqual(['a', 'b', 'c']);
    });
});
