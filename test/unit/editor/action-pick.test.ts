import type { FieldSection } from '@ha-websocket/editor-components/field-schema';
import { describe, expect, it } from 'vitest';

import { entriesForPickedAction } from '../../../src/nodes/action/editor/pick-action';

const schema: FieldSection[] = [
    {
        label: '',
        fields: [
            {
                name: 'brightness',
                label: 'b',
                selector: { number: {} },
            },
            {
                name: 'transition',
                label: 't',
                required: true,
                default: 5,
                selector: { number: {} },
            },
            {
                name: 'profile',
                label: 'p',
                required: true,
                default: 'relax',
                selector: { something_new: {} },
            },
            { name: 'flash', label: 'f', required: true },
        ],
    },
];

describe('entriesForPickedAction', () => {
    it('keeps matching entries with their type and value, drops the rest', () => {
        const result = entriesForPickedAction(
            {
                brightness: { type: 'msg', value: 'payload.b' },
                gone: { type: 'value', value: 1 },
            },
            schema,
        );
        expect(result.brightness).toEqual({ type: 'msg', value: 'payload.b' });
        expect(result).not.toHaveProperty('gone');
    });

    it('fills required fields that have a default', () => {
        const result = entriesForPickedAction({}, schema);
        expect(result.transition).toEqual({ type: 'value', value: 5 });
        expect(result.profile).toEqual({ type: 'jsonata', value: '"relax"' });
        expect(result).not.toHaveProperty('flash');
        expect(result).not.toHaveProperty('brightness');
    });

    it('fills a required dropdown with its first option, never optional ones', () => {
        const dropdown: FieldSection[] = [
            {
                label: '',
                fields: [
                    {
                        name: 'type',
                        label: 'Type',
                        required: true,
                        selector: { select: { options: ['daily', 'hourly'] } },
                    },
                    {
                        name: 'mode',
                        label: 'Mode',
                        selector: { select: { options: ['a'] } },
                    },
                ],
            },
        ];
        const result = entriesForPickedAction({}, dropdown);
        expect(result.type).toEqual({ type: 'value', value: 'daily' });
        expect(result).not.toHaveProperty('mode');
        const kept = entriesForPickedAction(
            { type: { type: 'value', value: 'hourly' } },
            dropdown,
        );
        expect(kept.type.value).toBe('hourly');
    });

    it('does not overwrite a kept entry with the default', () => {
        const result = entriesForPickedAction(
            { transition: { type: 'value', value: 9 } },
            schema,
        );
        expect(result.transition.value).toBe(9);
    });

    it('leaves entries alone when the action has no schema', () => {
        const entries = { x: { type: 'value', value: 1 } };
        expect(entriesForPickedAction(entries, undefined)).toBe(entries);
    });
});
