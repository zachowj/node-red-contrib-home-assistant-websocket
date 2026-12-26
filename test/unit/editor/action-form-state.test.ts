/* eslint-disable camelcase, no-template-curly-in-string -- Home Assistant's wire format, environment variables */
import type { HassServices } from 'home-assistant-js-websocket';
import jsonata from 'jsonata';
import { describe, expect, it } from 'vitest';

import {
    type ActionFormInputs,
    actionFormState,
    convertFormData,
} from '../../../src/nodes/action/editor/form-state';
import type { TargetRegistries } from '../../../src/nodes/action/editor/target-filter';

const services = {
    light: {
        turn_on: {
            target: { entity: { domain: 'light' } },
            fields: { brightness: { selector: { number: {} } } },
        },
    },
    backup: {
        create: { fields: { name: { selector: { text: {} } } } },
    },
    homeassistant: { restart: { fields: {} } },
    jellyfin: {
        play_media_shuffle: {
            target: {},
            fields: { media: { selector: { media: {} } } },
        },
    },
} as unknown as HassServices;

const registries = {
    entities: [
        { entity_id: 'light.desk', state: 'on', attributes: {} },
        { entity_id: 'sensor.door', state: 'on', attributes: {} },
    ],
    entityRegistry: [
        { entity_id: 'light.desk', area_id: 'office', labels: [] },
        { entity_id: 'sensor.door', area_id: 'hall', labels: [] },
    ],
    devices: [],
    areas: [
        { area_id: 'office', floor_id: null, labels: [] },
        { area_id: 'hall', floor_id: null, labels: [] },
    ],
    floors: [],
    labels: [],
} as unknown as TargetRegistries;

const notLoaded: TargetRegistries = {
    entities: [],
    entityRegistry: [],
    devices: [],
    areas: [],
    floors: [],
    labels: [],
};

const view = (inputs: Partial<ActionFormInputs> = {}) =>
    actionFormState({
        action: 'light.turn_on',
        targets: {},
        keepTargetRow: false,
        fields: {},
        data: '',
        dataType: 'jsonata',
        altTags: false,
        services,
        registries,
        jsonata,
        ...inputs,
    });

describe('actionFormState', () => {
    describe('the targets', () => {
        it.each([
            ['an entity', { entity: ['light.desk'] }],
            ['an area', { area: ['office'] }],
        ])('are fixed when they name %s', (_, targets) => {
            expect(view({ targets })).toMatchObject({
                entityIds: ['light.desk'],
                targetsFixed: true,
            });
        });

        it.each([
            ['a template', { entity: ['{{payload.id}}'] }],
            ['an environment variable', { entity: ['${ENTITY}'] }],
            ['all', { entity: ['all'] }],
            ['a dynamic area', { area: ['{{payload.area}}'] }],
        ])('are not fixed with %s', (_, targets) => {
            expect(view({ targets })).toMatchObject({
                entityIds: [],
                targetsFixed: false,
            });
        });

        it.each([
            ['a template', { entity: ['{{payload.id}}', 'light.desk'] }],
            ['an environment variable', { entity: ['${ID}', 'light.desk'] }],
            ['all', { entity: ['all', 'light.desk'] }],
            [
                'a dynamic area',
                { area: ['{{payload.area}}'], entity: ['light.desk'] },
            ],
        ])('keep the real entities beside %s', (_, targets) => {
            expect(view({ targets })).toMatchObject({
                entityIds: ['light.desk'],
                targetsFixed: false,
            });
        });

        it.each([
            ['json', '{"entity_id": "sensor.door"}'],
            ['jsonata', '{"entity_id": "sensor.door"}'],
            ['jsonata', '{"entity_id": payload}'],
        ])('stay as configured when %s Data is %s', (dataType, data) => {
            const targets = { entity: ['light.desk'] };
            const withData = view({ targets, data, dataType });
            const without = view({ targets, dataType });

            // Data was read, so it had the chance to change the targets
            expect(withData.dataKeys).toEqual(['entity_id']);
            expect(withData.entityIds).toEqual(without.entityIds);
            expect(withData.targetsFixed).toBe(without.targetsFixed);
            expect(without).toMatchObject({
                entityIds: ['light.desk'],
                targetsFixed: true,
            });
        });

        it('are not fixed when there are none', () => {
            expect(view({ targets: { entity: [], area: [] } })).toMatchObject({
                entityIds: [],
                targetsFixed: false,
            });
        });

        it('are not fixed when the action takes none', () => {
            expect(
                view({
                    action: 'backup.create',
                    targets: { entity: ['light.desk'] },
                }).targetsFixed,
            ).toBe(false);
        });

        it('wait for the registries, except for plain entities', () => {
            expect(
                view({ targets: { area: ['office'] }, registries: notLoaded }),
            ).toMatchObject({ entityIds: [], targetsFixed: false });
            expect(
                view({
                    targets: { area: [], entity: ['light.desk'] },
                    registries: notLoaded,
                }),
            ).toMatchObject({ entityIds: ['light.desk'], targetsFixed: true });
        });
    });

    describe('the target row', () => {
        const shown = (inputs: Partial<ActionFormInputs>) =>
            view(inputs).targetRowShown;

        it('shows for an action that takes targets, is unknown, or is a template', () => {
            expect(shown({ action: 'light.turn_on' })).toBe(true);
            expect(shown({ action: 'light.unknown' })).toBe(true);
            expect(shown({ action: '{{payload.action}}' })).toBe(true);
        });

        it('hides for an action that takes no targets', () => {
            expect(shown({ action: 'backup.create' })).toBe(false);
        });

        it('stays for leftover targets, also once the last is removed', () => {
            const held = { action: 'backup.create', keepTargetRow: true };
            expect(
                shown({ ...held, targets: { entity: ['light.desk'] } }),
            ).toBe(true);
            expect(shown({ ...held, targets: { entity: [] } })).toBe(true);
        });
    });

    describe('the allowed targets', () => {
        it('are what the action can act on', () => {
            expect(view().allowedIds).toMatchObject({
                entity: ['light.desk'],
                area: ['office'],
            });
        });

        it('are not restricted without a target filter', () => {
            expect(
                view({ action: 'jellyfin.play_media_shuffle' }).allowedIds,
            ).toBeUndefined();
            expect(view({ action: 'light.unknown' }).allowedIds).toBe(
                undefined,
            );
        });
    });

    describe('the action', () => {
        it('has its fields in the schema, whatever its case', () => {
            expect(view({ action: 'Light.Turn_On' })).toMatchObject({
                service: services.light.turn_on,
                schema: [{ fields: [{ name: 'brightness' }] }],
            });
        });

        it('has its quirks marked in the schema', () => {
            expect(
                view({ action: 'jellyfin.play_media_shuffle' }).schema[0]
                    .fields[0],
            ).toMatchObject({ name: 'media', mediaTypeOptional: true });
        });

        it.each(['', 'light.unknown', 'unknown.action', '{{payload.action}}'])(
            'has no fields when it is not known: "%s"',
            (action) => {
                expect(view({ action })).toMatchObject({
                    service: undefined,
                    schema: [],
                });
            },
        );

        it('can be known and have no fields', () => {
            expect(view({ action: 'homeassistant.restart' })).toMatchObject({
                service: services.homeassistant.restart,
                schema: [],
            });
        });
    });

    describe('Data', () => {
        it.each([
            ['json', '{"brightness": 5, "effect": "x"}'],
            ['jsonata', '{"brightness": payload, "effect": "x"}'],
        ])('as %s sets its keys and can be converted', (dataType, data) => {
            expect(view({ data, dataType })).toMatchObject({
                dataKeys: ['brightness', 'effect'],
                convert: { shown: true, enabled: true, reason: undefined },
            });
        });

        it.each(['', '  \n'])('that is blank has no convert row', (data) => {
            expect(view({ data })).toMatchObject({
                dataKeys: [],
                convert: { shown: false, enabled: false },
            });
        });

        it.each([
            ['json', '{"brightness": }', 'parse'],
            ['jsonata', '{"brightness": }', 'parseJsonata'],
            ['jsonata', 'payload', 'notObject'],
            ['json', '{"effect": "x"}', 'nothing'],
        ])('as %s, %s, says why it stays', (dataType, data, reason) => {
            expect(view({ data, dataType }).convert).toEqual({
                shown: true,
                enabled: false,
                reason,
            });
        });

        it('stays when the action is not known', () => {
            expect(
                view({
                    action: 'light.unknown',
                    data: '{"brightness": 5}',
                    dataType: 'json',
                }).convert,
            ).toEqual({ shown: true, enabled: false, reason: 'nothing' });
        });
    });

    it('converts Data to fields as the row says it can', () => {
        const inputs = {
            action: 'light.turn_on',
            fields: {},
            data: '{"brightness": 5, "effect": "x"}',
            dataType: 'json',
            altTags: false,
            services,
            jsonata,
        };
        expect(convertFormData(inputs)).toEqual({
            ok: true,
            fields: { brightness: { type: 'value', value: 5 } },
            data: '{\n  "effect": "x"\n}',
        });
    });
});
