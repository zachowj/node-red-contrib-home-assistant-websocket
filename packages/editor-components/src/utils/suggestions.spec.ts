/* eslint-disable camelcase -- Home Assistant's wire format */
import { describe, expect, it } from 'vitest';

import type { HaDataMap } from '../data/ha-data-source.js';
import { suggestConfig } from './field-schema.js';
import {
    attributeNameSuggestions,
    fieldSuggestions,
    stateSuggestions,
    type SuggestionData,
} from './suggestions.js';

const data =
    (stores: Partial<HaDataMap>): SuggestionData =>
    (kind) =>
        stores[kind];

const suggest = (selector: object, stores: Partial<HaDataMap> = {}) =>
    fieldSuggestions(suggestConfig(selector as never), [], data(stores));

describe('fieldSuggestions', () => {
    const configEntries = [
        { id: '2', name: 'Upstairs', domain: 'hue' },
        { id: '1', name: 'Attic', domain: 'hue' },
        { id: '3', name: 'Mail', domain: 'imap' },
    ];

    it('names the config entries of the integration', () => {
        expect(
            suggest(
                { config_entry: { integration: 'hue' } },
                { configEntries },
            ),
        ).toEqual([
            { value: '1', label: 'Attic', description: '1' },
            { value: '2', label: 'Upstairs', description: '2' },
        ]);
        expect(suggest({ config_entry: null }, { configEntries })).toHaveLength(
            3,
        );
    });

    it('adds the default theme only where the selector asks for it', () => {
        const themes = [{ id: 'Nord', name: 'Nord' }];
        expect(suggest({ theme: null }, { themes })).toEqual([
            { value: 'Nord', label: 'Nord' },
        ]);
        expect(
            suggest({ theme: { include_default: true } }, { themes })?.map(
                ({ value }) => value,
            ),
        ).toEqual(['default', 'Nord']);
        expect(suggest({ theme: { include_default: true } })).toEqual([
            { value: 'default', label: 'default' },
        ]);
    });

    it('names conversation agents and apps', () => {
        const options = [{ id: 'core_ssh', name: 'Terminal' }];
        const expected = [
            { value: 'core_ssh', label: 'Terminal', description: 'core_ssh' },
        ];
        expect(
            suggest(
                { conversation_agent: null },
                { conversationAgents: options },
            ),
        ).toEqual(expected);
        expect(suggest({ app: null }, { apps: options })).toEqual(expected);
        expect(suggest({ addon: null }, { apps: options })).toEqual(expected);
    });

    it('offers the languages of the selector, else those of Home Assistant', () => {
        const own = suggest({ language: { languages: ['fr', 'not a code'] } });
        expect(own?.map(({ value }) => value).sort()).toEqual([
            'fr',
            'not a code',
        ]);
        const all = suggest({ language: null })!.map(({ value }) => value);
        expect(all).toContain('zh-Hant');
        expect(all.length).toBeGreaterThan(50);
    });

    it('offers countries only when the selector lists them', () => {
        expect(suggest({ country: { countries: ['NL'] } })?.[0].value).toBe(
            'NL',
        );
        expect(suggest({ country: null })).toBeUndefined();
    });

    it('offers the icons entities use', () => {
        const icons = {
            components: {},
            entities: {},
            named: { 'mdi:sofa': 'M0 0' },
        };
        expect(suggest({ icon: null }, { icons })).toEqual([
            expect.objectContaining({
                value: 'mdi:sofa',
                icon: expect.stringContaining('M0 0'),
            }),
        ]);
    });

    it('offers the entities with a state class as statistics', () => {
        const entity = (entity_id: string, attribute_names: string[]) => ({
            entity_id,
            state: '1',
            attribute_names,
            attributes: { friendly_name: 'Power' },
        });
        expect(
            suggest(
                { statistic: { multiple: true } },
                {
                    entities: {
                        'sensor.a': entity('sensor.a', ['state_class']),
                        'sensor.b': entity('sensor.b', []),
                    },
                },
            ),
        ).toEqual([
            { value: 'sensor.a', label: 'Power', description: 'sensor.a' },
        ]);
    });

    it('has nothing before the data arrives, or for the other selectors', () => {
        const kinds = [
            'config_entry',
            'theme',
            'conversation_agent',
            'app',
            'icon',
            'statistic',
            'backup_location',
            'assist_pipeline',
        ];
        expect(
            kinds.filter((kind) => suggest({ [kind]: null }) !== undefined),
        ).toEqual([]);
        // the form says so for these, which depend on the picked entities
        expect(suggest({ state: null })).toEqual([]);
        expect(suggest({ attribute: null })).toEqual([]);
    });
});

describe('stateSuggestions', () => {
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
    it('uses an attribute that holds one string', () => {
        const media = {
            'media_player.a': {
                entity_id: 'media_player.a',
                state: 'playing',
                attributes: { source: 'TV' },
            },
        };
        expect(
            stateSuggestions(
                { attribute: 'source' },
                ['media_player.a'],
                media,
            ),
        ).toEqual(['TV']);
    });
    it('has no attribute values for an entity without attributes', () => {
        const bare = { 'light.a': { entity_id: 'light.a', state: 'on' } };
        expect(
            stateSuggestions(
                { attribute: 'effect' },
                ['light.a'],
                bare as never,
            ),
        ).toEqual([]);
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
    it('has no names for an entity it does not know, or without any', () => {
        expect(
            attributeNameSuggestions({}, ['x.y', 'light.bare'], {
                'light.bare': {},
            }),
        ).toEqual([]);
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
