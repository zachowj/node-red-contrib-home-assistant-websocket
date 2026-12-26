import type { FieldValue } from '@ha-websocket/editor-components/field-schema';
import type { HassServices } from 'home-assistant-js-websocket';
import { describe, expect, it } from 'vitest';

import { pickAction } from '../../../src/nodes/action/editor/pick-action';

const services = {
    light: {
        turn_on: {
            target: { entity: { domain: 'light' } },
            fields: {
                brightness: { selector: { number: {} } },
                transition: {
                    required: true,
                    default: 5,
                    selector: { number: {} },
                },
                profile: {
                    required: true,
                    default: 'relax',
                    selector: { something_new: {} },
                },
                flash: { required: true },
            },
        },
    },
    backup: {
        schedule: {
            fields: {
                type: {
                    required: true,
                    selector: { select: { options: ['daily', 'hourly'] } },
                },
                mode: { selector: { select: { options: ['a'] } } },
            },
        },
    },
} as unknown as HassServices;

describe('pickAction', () => {
    describe('targets', () => {
        const targets = {
            entity: ['light.desk', '{{payload.id}}'],
            area: ['office'],
        };
        const targetsAfter = (action: string, from = services) =>
            pickAction(action, { targets, fields: {} }, from).targets;

        it('are cleared when the action takes none', () => {
            expect(targetsAfter('backup.schedule')).toEqual({});
        });

        it.each([
            ['takes targets', 'light.turn_on'],
            ['is not known', 'backup.gone'],
            ['has a template in its name', 'backup.{{payload.name}}'],
            ['is cleared', ''],
        ])('are kept when the action %s', (_, action) => {
            expect(targetsAfter(action)).toEqual({
                entity: ['light.desk', '{{payload.id}}'],
                area: ['office'],
            });
        });

        it('are kept while the services are not loaded', () => {
            expect(targetsAfter('backup.schedule', {})).toEqual(targets);
        });
    });

    describe('fields', () => {
        const fieldsAfter = (action: string, fields: FieldValue) =>
            pickAction(action, { targets: {}, fields }, services).fields;

        it('keeps matching entries with their type and value, drops the rest', () => {
            const result = fieldsAfter('light.turn_on', {
                brightness: { type: 'msg', value: 'payload.b' },
                gone: { type: 'value', value: 1 },
            });
            expect(result.brightness).toEqual({
                type: 'msg',
                value: 'payload.b',
            });
            expect(result).not.toHaveProperty('gone');
        });

        it('fills required fields that have a default', () => {
            const result = fieldsAfter('light.turn_on', {});
            expect(result.transition).toEqual({ type: 'value', value: 5 });
            expect(result.profile).toEqual({
                type: 'jsonata',
                value: '"relax"',
            });
            expect(result).not.toHaveProperty('flash');
            expect(result).not.toHaveProperty('brightness');
        });

        it('fills a required dropdown with its first option, never optional ones', () => {
            const result = fieldsAfter('backup.schedule', {});
            expect(result.type).toEqual({ type: 'value', value: 'daily' });
            expect(result).not.toHaveProperty('mode');
            const kept = fieldsAfter('backup.schedule', {
                type: { type: 'value', value: 'hourly' },
            });
            expect(kept.type.value).toBe('hourly');
        });

        it('does not overwrite a kept entry with the default', () => {
            const result = fieldsAfter('light.turn_on', {
                transition: { type: 'value', value: 9 },
            });
            expect(result.transition.value).toBe(9);
        });

        it('leaves entries alone when the action is not known', () => {
            const entries = { x: { type: 'value', value: 1 } };
            expect(fieldsAfter('light.gone', entries)).toEqual({
                x: { type: 'value', value: 1 },
            });
        });
    });
});
