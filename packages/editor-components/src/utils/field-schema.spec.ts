import { describe, expect, it } from 'vitest';

import {
    attributeNameSuggestions,
    durationConfig,
    entityConfig,
    entityMatchesFilters,
    type FieldDef,
    fieldSupported,
    filterEntityIds,
    fixedEntryFor,
    hasIncludeCheckbox,
    initialValue,
    rangeText,
    sectionIsOpen,
    selectOptions,
    startingEntry,
    startingValue,
    stateSuggestions,
    textConfig,
    widgetFor,
    withEntry,
    withoutEntry,
} from './field-schema.js';

const field = (partial: Partial<FieldDef>): FieldDef => ({
    name: 'f',
    label: 'F',
    ...partial,
});

describe('widgetFor', () => {
    it('maps the basic selectors to a widget', () => {
        expect(widgetFor({ boolean: {} })).toBe('boolean');
        expect(widgetFor({ number: { min: 0 } })).toBe('number');
        expect(widgetFor({ text: {} })).toBe('text');
        expect(widgetFor({ select: { options: ['a'] } })).toBe('select');
        expect(widgetFor({ entity: {} })).toBe('entity');
    });

    it('never drops a Home Assistant selector from the form', () => {
        // every selector name has a widget, or starts on the raw JSONata
        // input; none of them leaves the field without a way to set it
        const known = [
            'action',
            'addon',
            'area',
            'assist_pipeline',
            'attribute',
            'backup_location',
            'boolean',
            'button_toggle',
            'choose',
            'color_rgb',
            'color_temp',
            'condition',
            'config_entry',
            'constant',
            'conversation_agent',
            'country',
            'date',
            'datetime',
            'device',
            'duration',
            'entity',
            'file',
            'floor',
            'icon',
            'label',
            'language',
            'location',
            'media',
            'number',
            'object',
            'qr_code',
            'select',
            'state',
            'statistic',
            'target',
            'template',
            'text',
            'theme',
            'time',
            'trigger',
            'a_selector_from_the_future',
        ];
        for (const kind of known) {
            const entry = startingEntry(field({ selector: { [kind]: {} } }));
            if (!['value', 'jsonata'].includes(entry.type))
                throw new Error(kind);
            expect(['value', 'jsonata']).toContain(entry.type);
        }
    });

    it('has none for unknown and missing selectors', () => {
        expect(widgetFor({ some_new: {} })).toBeUndefined();
        expect(widgetFor({ nonsense: null })).toBeUndefined();
        expect(widgetFor(undefined)).toBeUndefined();
    });

    it('maps the remaining selectors to a widget', () => {
        expect(widgetFor({ date: null })).toBe('date');
        expect(widgetFor({ time: {} })).toBe('time');
        expect(widgetFor({ datetime: {} })).toBe('datetime');
        expect(widgetFor({ duration: {} })).toBe('duration');
        expect(widgetFor({ color_rgb: null })).toBe('color');
        expect(widgetFor({ color_temp: {} })).toBe('color_temp');
        expect(widgetFor({ constant: { value: 1 } })).toBe('constant');
        expect(widgetFor({ select: { multiple: true } })).toBe('checkboxes');
        expect(widgetFor({ area: {} })).toBe('area');
        expect(widgetFor({ device: {} })).toBe('device');
        expect(widgetFor({ floor: {} })).toBe('floor');
        expect(widgetFor({ label: {} })).toBe('label');
        expect(widgetFor({ template: null })).toBe('template');
        expect(widgetFor({ text: { multiline: true } })).toBe('template');
    });

    it('suggests for string-id selectors', () => {
        for (const kind of ['state', 'config_entry', 'theme', 'language']) {
            expect(widgetFor({ [kind]: {} })).toBe('suggest');
        }
        expect(widgetFor({ icon: {} })).toBe('suggest');
        expect(widgetFor({ addon: {} })).toBe('suggest');
    });

    it('uses the media widget for the media selector', () => {
        expect(widgetFor({ media: {} })).toBe('media');
        expect(startingEntry(field({ selector: { media: {} } }))).toEqual({
            type: 'value',
            value: {},
        });
    });

    it('uses the structured widget for object-like selectors', () => {
        for (const kind of ['object', 'target', 'location', 'file']) {
            const selector = { [kind]: {} };
            expect(widgetFor(selector)).toBe('structured');
            expect(startingEntry(field({ selector }))).toEqual({
                type: 'value',
                value: {},
            });
            expect(fixedEntryFor(field({ selector }), { a: 1 })).toEqual({
                type: 'value',
                value: { a: 1 },
            });
        }
    });

    it('has none for a selector it does not know', () => {
        expect(widgetFor({ something_new: {} })).toBeUndefined();
    });

    it('lists the strings of a multiple text, even a multiline one', () => {
        expect(widgetFor({ text: { multiple: true } })).toBe('text_list');
        expect(widgetFor({ text: { multiple: true, multiline: true } })).toBe(
            'text_list',
        );
    });
});

describe('select options', () => {
    it('renders button_toggle as a select with its options', () => {
        const selector = { button_toggle: { options: ['a', 'b'] } };
        expect(widgetFor(selector)).toBe('select');
        expect(selectOptions(selector).map((o) => o.value)).toEqual(['a', 'b']);
        expect(startingEntry(field({ selector }))).toEqual({
            type: 'value',
            value: 'a',
        });
    });

    it('uses a combobox for custom_value and starts empty', () => {
        const selector = { select: { custom_value: true, options: ['a'] } };
        expect(widgetFor(selector)).toBe('combobox');
        expect(startingValue(field({ selector }))).toBe('');
        expect(initialValue(field({ selector }))).toBeUndefined();
    });

    it('keeps multiple as checkboxes even with custom_value', () => {
        expect(
            widgetFor({ select: { multiple: true, custom_value: true } }),
        ).toBe('checkboxes');
    });

    it('sorts by label when sort is true', () => {
        const selector = {
            select: {
                sort: true,
                options: [
                    { value: '1', label: 'Banana' },
                    { value: '2', label: 'apple' },
                    { value: '3', label: 'Cherry' },
                ],
            },
        };
        expect(selectOptions(selector).map((o) => o.label)).toEqual([
            'apple',
            'Banana',
            'Cherry',
        ]);
        expect(
            selectOptions({ select: { options: ['b', 'a'] } }).map(
                (o) => o.label,
            ),
        ).toEqual(['b', 'a']);
    });
});

describe('hasIncludeCheckbox', () => {
    it('is off for required fields and fields with no selector', () => {
        expect(
            hasIncludeCheckbox(
                field({ required: true, selector: { text: {} } }),
            ),
        ).toBe(false);
        expect(hasIncludeCheckbox(field({}))).toBe(false);
    });

    it('is off for a boolean that defaults to true', () => {
        expect(
            hasIncludeCheckbox(
                field({ selector: { boolean: {} }, default: true }),
            ),
        ).toBe(false);
        expect(hasIncludeCheckbox(field({ selector: { boolean: {} } }))).toBe(
            true,
        );
    });
});

describe('startingValue', () => {
    it('uses the default first', () => {
        expect(
            startingValue(field({ selector: { number: {} }, default: 5 })),
        ).toBe(5);
    });

    it('falls back by widget', () => {
        expect(startingValue(field({ selector: { boolean: {} } }))).toBe(false);
        expect(startingValue(field({ selector: { number: { min: 2 } } }))).toBe(
            2,
        );
        expect(startingValue(field({ selector: { number: {} } }))).toBe(0);
        expect(startingValue(field({ selector: { text: {} } }))).toBe('');
        expect(
            startingValue(field({ selector: { entity: { multiple: true } } })),
        ).toEqual([]);
    });

    it('starts a ticked dropdown on its first option', () => {
        const selector = {
            select: { options: ['daily', { value: 'hourly' }] },
        };
        expect(startingValue(field({ selector }))).toBe('daily');
        expect(startingValue(field({ selector, default: 'hourly' }))).toBe(
            'hourly',
        );
    });

    it('ignores a default that a dropdown does not offer', () => {
        const selector = { select: { options: ['home', 'away'] } };
        const bad = field({ selector, default: true });
        expect(startingValue(bad)).toBe('home');
        expect(initialValue(bad)).toBe('home');
    });

    it('keeps an unlisted default where other values are allowed', () => {
        const custom = { select: { options: ['a'], custom_value: true } };
        expect(startingValue(field({ selector: custom, default: 'z' }))).toBe(
            'z',
        );
        const open = { select: { options: [] } };
        expect(startingValue(field({ selector: open, default: 'z' }))).toBe(
            'z',
        );
    });

    it('starts a field with no widget on JSONata', () => {
        expect(startingEntry(field({ selector: { some_new: {} } }))).toEqual({
            type: 'jsonata',
            value: '',
        });
    });
});

describe('entries', () => {
    it('adds and removes without touching the others', () => {
        const a = { x: { type: 'value', value: 1 } };
        const b = withEntry(a, 'y', { type: 'msg', value: 'p' });
        expect(b).toEqual({ ...a, y: { type: 'msg', value: 'p' } });
        expect(withoutEntry(b, 'y')).toEqual(a);
        expect(a).toEqual({ x: { type: 'value', value: 1 } });
    });
});

describe('sectionIsOpen', () => {
    const section = {
        label: 's',
        collapsed: true,
        fields: [field({ name: 'a' })],
    };

    it('opens a collapsed section that holds an included field', () => {
        expect(sectionIsOpen(section, {})).toBe(false);
        expect(sectionIsOpen(section, { a: { type: 'value', value: 1 } })).toBe(
            true,
        );
        expect(sectionIsOpen({ ...section, collapsed: false }, {})).toBe(true);
    });
});

describe('starting values of the remaining widgets', () => {
    const start = (selector: FieldDef['selector']) =>
        startingValue(field({ selector }));

    it('follows the spec', () => {
        expect(start({ date: null })).toBe('');
        expect(start({ duration: {} })).toEqual({ seconds: 0 });
        expect(start({ duration: { enable_day: true } })).toEqual({
            seconds: 0,
        });
        expect(start({ text: { multiple: true } })).toEqual([]);
        expect(start({ color_rgb: null })).toEqual([255, 255, 255]);
        expect(start({ color_temp: { min: 2200 } })).toBe(2200);
        expect(start({ color_temp: { unit: 'mired' } })).toBe(153);
        expect(start({ color_temp: {} })).toBe(2000);
        expect(start({ constant: { value: 'x' } })).toBe('x');
        expect(start({ select: { multiple: true } })).toEqual([]);
        expect(start({ area: { multiple: true } })).toEqual([]);
        expect(start({ floor: {} })).toBe('');
        expect(start({ template: null })).toBe('');
    });

    it('prefers the default', () => {
        expect(
            startingValue(
                field({
                    default: ['a'],
                    selector: { select: { multiple: true } },
                }),
            ),
        ).toEqual(['a']);
    });
});

describe('number range', () => {
    it('describes min and max', () => {
        expect(rangeText({ min: 0, max: 100 })).toBe('0 – 100');
        expect(rangeText({ min: 1 })).toBe('≥ 1');
        expect(rangeText({ max: 9 })).toBe('≤ 9');
        expect(rangeText({})).toBe('');
    });
});

describe('suggestions', () => {
    const entities = {
        'light.a': {
            entity_id: 'light.a',
            state: 'on',
            attributes: { effect_list: ['rainbow', 'none'] },
        },
        'climate.b': {
            entity_id: 'climate.b',
            state: 'heat',
            attributes: { hvac_modes: ['heat', 'off'] },
        },
    };
    it('uses the states of the entities', () => {
        expect(
            stateSuggestions({}, ['light.a', 'climate.b', 'x.y'], entities),
        ).toEqual(['on', 'heat']);
    });
    it('uses the options of an input_select or select, not its state', () => {
        const withOptions = {
            'input_select.washer': {
                entity_id: 'input_select.washer',
                state: 'Empty',
                attributes: { options: ['Empty', 'Running', 'Finished'] },
            },
        };
        expect(
            stateSuggestions({}, ['input_select.washer'], withOptions),
        ).toEqual(['Empty', 'Running', 'Finished']);
    });
    it('uses an attribute list or value', () => {
        expect(
            stateSuggestions({ attribute: 'effect' }, ['light.a'], entities),
        ).toEqual(['rainbow', 'none']);
        expect(
            stateSuggestions(
                { attribute: 'hvac_mode' },
                ['climate.b'],
                entities,
            ),
        ).toEqual(['heat', 'off']);
    });
    it('prefers the selector entity_id', () => {
        expect(
            stateSuggestions({ entity_id: 'light.a' }, ['climate.b'], entities),
        ).toEqual(['on']);
    });
});

describe('attributeNameSuggestions', () => {
    const entities = {
        'light.a': {
            entity_id: 'light.a',
            state: 'on',
            attribute_names: ['brightness', 'effect'],
            attributes: { friendly_name: 'A' },
        },
        'light.old': {
            entity_id: 'light.old',
            state: 'on',
            attributes: { friendly_name: 'Old', icon: 'mdi:x' },
        },
    };
    it('lists every attribute name of the targeted entities', () => {
        expect(attributeNameSuggestions({}, ['light.a'], entities)).toEqual([
            'brightness',
            'effect',
        ]);
    });
    it('falls back to the sent attribute keys without names', () => {
        expect(attributeNameSuggestions({}, ['light.old'], entities)).toEqual([
            'friendly_name',
            'icon',
        ]);
    });
    it('prefers the selector entity_id', () => {
        expect(
            attributeNameSuggestions(
                { entity_id: 'light.old' },
                ['light.a'],
                entities,
            ),
        ).toEqual(['friendly_name', 'icon']);
    });
});

describe('fieldSupported', () => {
    const states = {
        'light.a': { attributes: { supported_features: 4, modes: ['hs'] } },
        'light.b': { attributes: { supported_features: 0, modes: 'xy' } },
    };

    it('supports a field with no filter', () => {
        expect(fieldSupported(field({}), [], states)).toBe(true);
    });

    it('passes when any entity has any listed feature', () => {
        const f = field({ filter: { supported_features: [1, 4] } });
        expect(fieldSupported(f, ['light.b', 'light.a'], states)).toBe(true);
        expect(fieldSupported(f, ['light.b'], states)).toBe(false);
        expect(fieldSupported(f, [], states)).toBe(false);
        expect(fieldSupported(f, ['light.missing'], states)).toBe(false);
    });

    it('matches attribute values and elements of list values', () => {
        const f = field({ filter: { attribute: { modes: ['hs', 'xy'] } } });
        expect(fieldSupported(f, ['light.a'], states)).toBe(true);
        expect(fieldSupported(f, ['light.b'], states)).toBe(true);
        const g = field({ filter: { attribute: { modes: ['rgb'] } } });
        expect(fieldSupported(g, ['light.a', 'light.b'], states)).toBe(false);
        const h = field({ filter: { attribute: { absent: ['x'] } } });
        expect(fieldSupported(h, ['light.a'], states)).toBe(false);
    });

    it('shows the light.turn_on brightness fields for a dimmable light', () => {
        // the filter Home Assistant gives light.turn_on's brightness fields
        const brightness = field({
            name: 'brightness_step',
            filter: {
                attribute: {
                    supported_color_modes: [
                        'brightness',
                        'color_temp',
                        'hs',
                        'xy',
                        'rgb',
                        'rgbw',
                        'rgbww',
                        'white',
                    ],
                },
            },
        });
        const lights = {
            'light.night_light': {
                attributes: { supported_color_modes: ['color_temp', 'xy'] },
            },
            'light.plug': { attributes: { supported_color_modes: ['onoff'] } },
            // what the editor held before the attribute was sent
            'light.bare': { attributes: { supported_features: 0 } },
        };
        expect(fieldSupported(brightness, ['light.night_light'], lights)).toBe(
            true,
        );
        expect(fieldSupported(brightness, ['light.plug'], lights)).toBe(false);
        expect(fieldSupported(brightness, ['light.bare'], lights)).toBe(false);
    });

    it('needs both the feature and the attribute on one entity', () => {
        const f = field({
            filter: { supported_features: [4], attribute: { modes: ['xy'] } },
        });
        expect(fieldSupported(f, ['light.a', 'light.b'], states)).toBe(false);
    });
});

describe('fixedEntryFor', () => {
    it('is a fixed value where the field has a widget', () => {
        expect(
            fixedEntryFor(field({ selector: { boolean: null } }), true),
        ).toEqual({ type: 'value', value: true });
    });

    it('is a JSONata expression where it has none', () => {
        expect(
            fixedEntryFor(field({ selector: { some_new: {} } }), { a: 1 }),
        ).toEqual({ type: 'jsonata', value: '{"a":1}' });
    });
});

describe('initialValue', () => {
    const selector = { select: { options: [{ value: 'a', label: 'A' }, 'b'] } };

    it('prefers the default, else the first dropdown option', () => {
        expect(initialValue(field({ selector, default: 'b' }))).toBe('b');
        expect(initialValue(field({ selector }))).toBe('a');
    });

    it('is undefined for other fields without a default', () => {
        expect(initialValue(field({ selector: { number: {} } }))).toBe(
            undefined,
        );
        expect(initialValue(field({ selector: { select: {} } }))).toBe(
            undefined,
        );
        expect(
            initialValue(
                field({
                    selector: { select: { options: ['a'], multiple: true } },
                }),
            ),
        ).toBe(undefined);
    });
});

describe('textConfig', () => {
    it('reads type, prefix and suffix', () => {
        expect(
            textConfig({
                text: { type: 'password', prefix: '$', suffix: 'x' },
            }),
        ).toEqual({ type: 'password', prefix: '$', suffix: 'x' });
    });
    it('defaults to plain text and drops what is not a string', () => {
        expect(textConfig({ text: {} })).toEqual({
            type: 'text',
            prefix: undefined,
            suffix: undefined,
        });
        expect(textConfig({ text: { type: 3, prefix: 1 } }).type).toBe('text');
        expect(textConfig({ text: { prefix: 1 } }).prefix).toBeUndefined();
    });
});

describe('durationConfig', () => {
    it('reads the flags', () => {
        expect(durationConfig({ duration: {} })).toEqual({
            enableDay: false,
            enableMillisecond: false,
            allowNegative: false,
        });
        expect(
            durationConfig({
                duration: {
                    enable_day: true,
                    enable_millisecond: true,
                    allow_negative: true,
                },
            }),
        ).toEqual({
            enableDay: true,
            enableMillisecond: true,
            allowNegative: true,
        });
    });
});

describe('entityConfig', () => {
    const cfg = (entity: unknown) => entityConfig({ entity } as never);

    it('reads the legacy top-level domain', () => {
        expect(cfg({ domain: 'light' }).domain).toBe('light');
        expect(cfg({ domain: ['light', 'switch'] }).domain).toBe(
            'light switch',
        );
    });

    it('reads filter.domain from a filter list entry', () => {
        expect(cfg({ filter: [{ domain: 'light' }] }).domain).toBe('light');
        expect(cfg({ filter: { domain: ['fan', 'light'] } }).domain).toBe(
            'fan light',
        );
    });

    it('joins domains of several filter entries', () => {
        expect(
            cfg({ filter: [{ domain: 'light' }, { domain: 'switch' }] }).domain,
        ).toBe('light switch');
    });

    it('does not narrow by domain when an entry has no domain', () => {
        expect(
            cfg({ filter: [{ domain: 'light' }, { integration: 'hue' }] })
                .domain,
        ).toBe('');
    });

    it('reads include and exclude entities', () => {
        const c = cfg({
            include_entities: ['light.a'],
            exclude_entities: ['light.b'],
        });
        expect(c.include).toEqual(['light.a']);
        expect(c.exclude).toEqual(['light.b']);
        expect(cfg({}).include).toEqual([]);
    });
});

describe('filterEntityIds', () => {
    const ids = ['light.a', 'light.b', 'switch.c'];
    it('limits to the include list', () => {
        expect(
            filterEntityIds(ids, { include: ['light.a', 'switch.c'] }),
        ).toEqual(['light.a', 'switch.c']);
    });
    it('removes the exclude list', () => {
        expect(filterEntityIds(ids, { exclude: ['light.b'] })).toEqual([
            'light.a',
            'switch.c',
        ]);
    });
    it('keeps all without a filter', () => {
        expect(filterEntityIds(ids, {})).toEqual(ids);
    });
});

describe('entityConfig filters', () => {
    const cfg = (entity: unknown) => entityConfig({ entity } as never);

    it('reads integration, device_class and supported_features', () => {
        expect(
            cfg({
                filter: [
                    {
                        integration: 'hue',
                        device_class: ['motion', 'door'],
                        supported_features: [1, [2, 4]],
                    },
                ],
            }).filters,
        ).toEqual([
            {
                domain: [],
                integration: ['hue'],
                device_class: ['motion', 'door'],
                supported_features: [1, [2, 4]],
            },
        ]);
    });

    it('reads legacy top-level integration and device_class', () => {
        expect(
            cfg({
                domain: 'sensor',
                integration: 'hue',
                device_class: 'motion',
            }).filters,
        ).toEqual([
            {
                domain: ['sensor'],
                integration: ['hue'],
                device_class: ['motion'],
                supported_features: [],
            },
        ]);
    });

    it('has no filters for a bare selector', () => {
        expect(cfg({}).filters).toEqual([]);
    });
});

describe('entityMatchesFilters', () => {
    const entry = (e: Record<string, unknown>) =>
        entityConfig({ entity: { filter: [e] } } as never).filters;
    const light = (attributes = {}, platform?: string) => ({
        entityId: 'light.a',
        attributes,
        platform,
    });

    it('passes everything without filters', () => {
        expect(entityMatchesFilters([], light())).toBe(true);
    });

    it('matches the integration to the registry platform', () => {
        const f = entry({ integration: 'hue' });
        expect(entityMatchesFilters(f, light({}, 'hue'))).toBe(true);
        expect(entityMatchesFilters(f, light({}, 'zha'))).toBe(false);
    });

    it('does not hide an entity whose platform is unknown', () => {
        // registry not loaded, or the entity has no registry entry
        const f = entry({ integration: 'hue' });
        expect(entityMatchesFilters(f, light())).toBe(true);
    });

    it('matches any listed device class', () => {
        const f = entry({ device_class: ['motion', 'door'] });
        expect(entityMatchesFilters(f, light({ device_class: 'door' }))).toBe(
            true,
        );
        expect(entityMatchesFilters(f, light({ device_class: 'smoke' }))).toBe(
            false,
        );
        expect(entityMatchesFilters(f, light())).toBe(false);
    });

    it('matches supported features: any entry, every bit of a nested one', () => {
        const f = entry({ supported_features: [1, [2, 4]] });
        const has = (n: number) =>
            entityMatchesFilters(f, light({ supported_features: n }));
        expect(has(1)).toBe(true);
        expect(has(6)).toBe(true);
        expect(has(2)).toBe(false);
        expect(has(0)).toBe(false);
    });

    it('needs every key of one entry', () => {
        const f = entry({ domain: 'light', integration: 'hue' });
        expect(entityMatchesFilters(f, light({}, 'hue'))).toBe(true);
        expect(
            entityMatchesFilters(f, {
                entityId: 'switch.a',
                attributes: {},
                platform: 'hue',
            }),
        ).toBe(false);
    });

    it('passes when any entry matches', () => {
        const f = entityConfig({
            entity: {
                filter: [{ integration: 'hue' }, { device_class: 'motion' }],
            },
        } as never).filters;
        expect(entityMatchesFilters(f, light({}, 'hue'))).toBe(true);
        expect(
            entityMatchesFilters(f, light({ device_class: 'motion' }, 'zha')),
        ).toBe(true);
        expect(entityMatchesFilters(f, light({}, 'zha'))).toBe(false);
    });
});
