/* eslint-disable camelcase -- Home Assistant's wire format */
import { describe, expect, it } from 'vitest';

import type { HaEntity, HaIcons } from '../data/ha-data-source.js';
import {
    entityIconPath,
    FALLBACK_ENTITY_ICON,
    svgIcon,
} from './entity-icon.js';

const icons: HaIcons = {
    components: {
        light: { _: { default: 'LIGHT', state: { off: 'LIGHT_OFF' } } },
        binary_sensor: {
            _: { default: 'BINARY' },
            door: { default: 'DOOR_CLOSED', state: { on: 'DOOR_OPEN' } },
        },
    },
    entities: {
        hue: { light: { ceiling: { default: 'CEILING' } } },
    },
    named: { 'mdi:sofa': 'SOFA' },
};

const entity = (
    entity_id: string,
    state = 'on',
    attributes: HaEntity['attributes'] = {},
): HaEntity => ({ entity_id, state, attributes });

describe('entityIconPath', () => {
    it('uses the icon the entity sets', () => {
        expect(
            entityIconPath(
                entity('light.a', 'on', { icon: 'mdi:sofa' }),
                icons,
            ),
        ).toBe('SOFA');
    });

    it('uses the translation key icon of the registry entry', () => {
        expect(
            entityIconPath(entity('light.a'), icons, {
                id: '1',
                entity_id: 'light.a',
                platform: 'hue',
                translation_key: 'ceiling',
            }),
        ).toBe('CEILING');
    });

    it('uses the device class icon, by state', () => {
        const door = (state: string) =>
            entity('binary_sensor.a', state, { device_class: 'door' });
        expect(entityIconPath(door('on'), icons)).toBe('DOOR_OPEN');
        expect(entityIconPath(door('off'), icons)).toBe('DOOR_CLOSED');
    });

    it('falls back to the domain icon, by state', () => {
        expect(entityIconPath(entity('light.a', 'off'), icons)).toBe(
            'LIGHT_OFF',
        );
        expect(
            entityIconPath(
                entity('binary_sensor.a', 'on', { device_class: 'gas' }),
                icons,
            ),
        ).toBe('BINARY');
    });

    it('falls back to a bookmark for an unknown domain or named icon', () => {
        expect(entityIconPath(entity('foo.a'), icons)).toBe(
            FALLBACK_ENTITY_ICON,
        );
        expect(
            entityIconPath(entity('foo.a', 'on', { icon: 'mdi:nope' }), icons),
        ).toBe(FALLBACK_ENTITY_ICON);
    });
});

describe('svgIcon', () => {
    it('keeps only path characters', () => {
        expect(svgIcon('M1,2"/><script>')).toBe(
            '<svg class="ha-icon" viewBox="0 0 24 24"><path d="M1,2script"/></svg>',
        );
    });
});
