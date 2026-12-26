import type { HassServices } from 'home-assistant-js-websocket';
import { describe, expect, it } from 'vitest';

import {
    actionTargetFilters,
    takesTargets,
} from '../../../src/nodes/action/editor/targets';

const services = {
    light: {
        turn_on: { fields: {}, target: { entity: { domain: 'light' } } },
        many: {
            fields: {},
            target: {
                entity: [
                    { integration: 'hue', supported_features: [4] },
                    { domain: ['light', 'switch'], device_class: 'outlet' },
                ],
            },
        },
        any_target: { fields: {}, target: {} },
    },
    notify: { send: { fields: {} } },
} as unknown as HassServices;

describe('takesTargets', () => {
    it.each([
        ['an action with a target', 'light.turn_on', true],
        ['an action with an unfiltered target', 'light.any_target', true],
        ['an action without a target', 'notify.send', false],
        ['a name in another case', 'Notify.Send', false],
        ['an action that is not known', 'light.gone', true],
        ['a domain that is not known', 'gone.turn_on', true],
        ['a templated name', 'notify.{{payload.name}}', true],
        ['no action', '', true],
    ])('%s', (_, action, expected) => {
        expect(takesTargets(action, services)).toBe(expected);
    });

    it('is true while the services are not loaded', () => {
        expect(takesTargets('notify.send', {})).toBe(true);
    });
});

describe('actionTargetFilters', () => {
    it('reads one filter, with a single domain as a list', () => {
        expect(actionTargetFilters('Light.turn_on', services)).toEqual([
            { domain: ['light'] },
        ]);
    });

    it('reads a list of filters', () => {
        expect(actionTargetFilters('light.many', services)).toEqual([
            { integration: 'hue', supported_features: [4] },
            { domain: ['light', 'switch'], device_class: ['outlet'] },
        ]);
    });

    it.each([
        ['a target without a filter', 'light.any_target'],
        ['an action without a target', 'notify.send'],
        ['an action that is not known', 'light.gone'],
        ['no action', ''],
    ])('has none for %s', (_, action) => {
        expect(actionTargetFilters(action, services)).toEqual([]);
    });
});
