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

    it('matches the context, alone and with the label', () => {
        const tablets = [
            { value: 'a', label: 'Tablet', context: 'Kitchen › Wall' },
            { value: 'b', label: 'Tablet', context: 'Office › Desk' },
        ];
        const values = (query: string) =>
            filterItems(tablets, query).map((i) => i.value);
        expect(values('kitchen')).toEqual(['a']);
        expect(values('tablet desk')).toEqual(['b']);
    });

    it('ranks a context match below a name match for a single word', () => {
        const ranked = filterItems(
            [
                { value: 'a', label: 'Power', context: 'Hall › Light switch' },
                {
                    value: 'b',
                    label: 'Battery',
                    context: 'Living › Night lamp',
                },
                { value: 'c', label: 'Porch light' },
            ],
            'light',
        );
        // scattered letters in the context don't match at all
        expect(ranked.map((i) => i.value)).toEqual(['c', 'a']);
    });

    it('puts what is in the place first when the query starts with it', () => {
        const ranked = filterItems(
            [
                { value: 'light.kitchen_sign', label: 'Kitchen light sign' },
                {
                    value: 'sensor.ceiling_power',
                    label: 'Ceiling light power',
                    context: 'Kitchen › Ceiling',
                },
                { value: 'light.lamp', label: 'Lamp', context: 'Kitchen' },
                {
                    value: 'light.kitchen_light',
                    label: 'Light',
                    context: 'Kitchen › Ceiling',
                },
                { value: 'light.hall', label: 'Hall', context: 'Hall' },
            ],
            'kitchen light',
        );
        expect(ranked.map((i) => i.value)).toEqual([
            'light.lamp',
            'light.kitchen_light',
            'light.kitchen_sign',
            'sensor.ceiling_power',
        ]);
    });

    it.each([
        ['living room light', ['in-area', 'named']],
        ['living room desk light', ['named', 'in-area']],
    ])('takes all the words of a place in "%s"', (query, expected) => {
        const ranked = filterItems(
            [
                { value: 'named', label: 'Living room desk light' },
                {
                    value: 'in-area',
                    label: 'Light',
                    context: 'Living Room › Desk lamp',
                },
                { value: 'other', label: 'Light', context: 'Office › Desk' },
            ],
            query,
        );
        expect(ranked.map((i) => i.value)).toEqual(expected);
    });

    it.each(['living room tv power', 'tv living room power'])(
        'ranks a match on area, device and entity highest for "%s"',
        (query) => {
            const ranked = filterItems(
                [
                    { value: 'sensor.a', label: 'Old living room TV power' },
                    {
                        value: 'sensor.b',
                        label: 'TV power',
                        context: 'Living Room › Smart plug',
                    },
                    {
                        value: 'sensor.c',
                        label: 'Power',
                        context: 'Living Room › Samsung TV',
                    },
                    {
                        value: 'sensor.d',
                        label: 'Power',
                        context: 'Bedroom › Samsung TV',
                    },
                ],
                query,
            );
            expect(ranked[0].value).toBe('sensor.c');
            expect(ranked).toHaveLength(3);
        },
    );

    it.each([
        ['light.kitchen', ['light.kitchen', 'light.kitchen_light']],
        ['kitchen_light', ['light.kitchen_light', 'light.old_kitchen_light']],
    ])('puts the ids first when the query is one: "%s"', (query, expected) => {
        const ids = [
            'light.old_kitchen_light',
            'light.kitchen_light',
            'light.kitchen',
        ];
        const ranked = filterItems(
            [
                {
                    value: 'sensor.x',
                    label: `${query} helper`,
                    context: 'Kitchen › Light',
                },
                ...ids.map((id) => ({ value: id, label: 'Light' })),
            ],
            query,
        );
        expect(ranked.map((i) => i.value).slice(0, expected.length)).toEqual(
            expected,
        );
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

/** Searches people might type. Add a line when one gives a poor result. */
describe('filterItems on a home', () => {
    const entity = (value: string, label: string, context?: string) => ({
        value,
        label,
        context,
        description: value,
    });
    const home = [
        entity('climate.bed_1', 'Bed 1', 'Bedroom › Bed 1'),
        entity('climate.bed_10', 'Bed 10', 'Bedroom › Bed 10'),
        entity('light.hue_3', 'Ceiling', 'Kitchen › Hue ceiling'),
        entity('light.bench', 'Kitchen bench light', 'Kitchen › Bench strip'),
        entity('light.downlights', 'Kitchen light', 'Kitchen › Downlights'),
        entity('light.hue_7', 'Lampe', 'Küche › Hängelampe'),
        entity('light.old', 'Old living room light'),
        entity('sensor.tv_power', 'Power', 'Living Room › Samsung TV'),
        entity('sensor.light_power', 'Power', 'Kitchen › Kitchen light'),
        entity('light.reading', 'Reading lamp', 'Living Room › Reading lamp'),
        entity('media_player.tv', 'Samsung TV', 'Living Room › Samsung TV'),
    ];

    it.each<[string, string[]]>([
        // the exact name, then the lights in the place, then their sensors
        [
            'kitchen light',
            [
                'light.downlights',
                'light.hue_3',
                'light.bench',
                'sensor.light_power',
            ],
        ],
        [
            'light kitchen',
            [
                'light.hue_3',
                'light.bench',
                'light.downlights',
                'sensor.light_power',
            ],
        ],
        ['bed 1', ['climate.bed_1', 'climate.bed_10']],
        ['samsung tv', ['media_player.tv', 'sensor.tv_power']],
        ['power tv living room', ['sensor.tv_power']],
        // joined up, or with punctuation
        ['livingroom light', ['light.reading', 'light.old']],
        ['living-room light', ['light.reading', 'light.old']],
        ['living_room light', ['light.reading', 'light.old']],
        // without the accents, and with them
        ['kuche', ['light.hue_7']],
        ['Küche lampe', ['light.hue_7']],
        ['hangelampe', ['light.hue_7']],
    ])('"%s"', (query, expected) => {
        expect(filterItems(home, query).map((i) => i.value)).toEqual(expected);
    });

    it.each<[string, string[]]>([
        ['climate.', ['climate.bed_1', 'climate.bed_10']],
        ['light. living room', ['light.reading', 'light.old']],
        ['living room light.', ['light.reading', 'light.old']],
        ['light. media_player. samsung', ['media_player.tv']],
        ['sensor. kitchen', ['sensor.light_power']],
        ['light. nowhere', []],
    ])('leaves only the domain in "%s"', (query, expected) => {
        expect(filterItems(home, query).map((i) => i.value)).toEqual(expected);
    });

    it.each(['door.', 'door. hall', 'light.kichen'])(
        'takes the dot in "%s" as it is',
        (query) => {
            const items = [
                entity('binary_sensor.hall_door_open', 'Door open', 'Hall'),
                entity('light.kitchen', 'Kitchen'),
            ];
            expect(filterItems(items, query)).toEqual([]);
        },
    );

    it('takes a word with a dot as a word when it is no domain', () => {
        const items = [entity('person.smith', 'Dr. Smith')];
        expect(filterItems(items, 'dr. smith')).toEqual(items);
    });

    it('puts a light above other entities named after lights', () => {
        const garage = [
            entity(
                'event.garage_lights',
                'Garage Lights Event value',
                'Garage Lights',
            ),
            entity('light.garage_1', 'Output 1 Garage 1 Light', 'Output 1'),
        ];
        expect(filterItems(garage, 'garage light')[0].value).toBe(
            'light.garage_1',
        );
    });

    // a device called "Light" puts that at the start of all its entities
    it.each<[string, string[]]>([
        ['kitchen light', ['light.kitchen_light']],
        ['kitchen_light', ['switch.kitchen_light', 'light.kitchen_light']],
        ['switch.kitchen_light', ['switch.kitchen_light']],
        ['light kitchen', ['light.kitchen_light']],
        ['light', ['light.kitchen_light']],
        ['kitchen switch', ['switch.kitchen_light']],
        ['kitchen light firmware', ['update.kitchen_light_firmware']],
    ])('"%s", among the entities of one device', (query, first) => {
        const device = [
            entity(
                'sensor.kitchen_light_electric_consumption_w',
                'Light Electric Consumption [W]',
                'Kitchen › Light',
            ),
            entity(
                'update.kitchen_light_firmware',
                'Light Firmware',
                'Kitchen › Light',
            ),
            entity(
                'switch.kitchen_light',
                'Light Kitchen Light',
                'Kitchen › Light',
            ),
            entity(
                'light.kitchen_light',
                'Light Kitchen Light',
                'Kitchen › Light',
            ),
        ];
        expect(
            filterItems(device, query)
                .map((i) => i.value)
                .slice(0, first.length),
        ).toEqual(first);
    });
});
