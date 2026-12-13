/* eslint-disable camelcase -- Home Assistant's wire format */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Data from '../../../src/editor/data';
import type * as HaIcons from '../../../src/editor/haIcons';

const getIcons = vi.fn();
const getMdiPaths = vi.fn();
vi.mock('../../../src/editor/haResources', () => ({ getIcons, getMdiPaths }));

let data: typeof Data;
let haIcons: typeof HaIcons;

const flush = () => new Promise((resolve) => setTimeout(resolve));

const entity = (entity_id: string, icon?: string) => ({
    entity_id,
    state: 'on',
    attributes: { icon },
});

describe('editor entity icons', () => {
    beforeEach(async () => {
        vi.resetModules();
        getIcons.mockReset();
        getMdiPaths.mockReset();
        data = await import('../../../src/editor/data');
        haIcons = await import('../../../src/editor/haIcons');
    });

    it('loads domain, translation key and named icons, and says so', async () => {
        getIcons.mockImplementation(async (_: string, category: string) =>
            category === 'entity_component'
                ? { light: { _: { default: 'LIGHT' } } }
                : { hue: { light: { ceiling: { default: 'CEILING' } } } },
        );
        getMdiPaths.mockResolvedValue({ 'mdi:sofa': 'SOFA' });
        data.updateEntities('homeassistant/entities/s1', {
            'light.a': entity('light.a', 'mdi:sofa'),
        } as any);
        data.updateEntityRegistry('homeassistant/entityRegistry/s1', [
            {
                id: '1',
                entity_id: 'light.b',
                platform: 'hue',
                translation_key: 'ceiling',
            },
        ] as any);
        const cb = vi.fn();
        data.changes.addEventListener('icons/s1', cb);

        expect(haIcons.getEntityIcons('s1')).toBeUndefined();
        await flush();

        expect(cb).toHaveBeenCalled();
        expect(haIcons.getEntityIcons('s1')).toEqual({
            components: { light: { _: { default: 'LIGHT' } } },
            entities: { hue: { light: { ceiling: { default: 'CEILING' } } } },
            named: { 'mdi:sofa': 'SOFA' },
        });
        expect(getIcons).toHaveBeenCalledWith('s1', 'entity', ['hue']);
        expect(getMdiPaths).toHaveBeenCalledWith('s1', ['mdi:sofa']);
    });

    it('asks only for names it has not asked for', async () => {
        getIcons.mockResolvedValue({ light: {} });
        getMdiPaths.mockImplementation(async (_: string, names: string[]) =>
            Object.fromEntries(names.map((name) => [name, name])),
        );
        data.updateEntities('homeassistant/entities/s1', {
            'light.a': entity('light.a', 'mdi:sofa'),
        } as any);
        haIcons.getEntityIcons('s1');
        await flush();
        data.updateEntity('homeassistant/entity/s1', [
            entity('light.b', 'mdi:lamp'),
        ] as any);
        await flush();

        expect(getMdiPaths.mock.calls.map(([, names]) => names)).toEqual([
            ['mdi:sofa'],
            ['mdi:lamp'],
        ]);
        expect(haIcons.getEntityIcons('s1')?.named).toEqual({
            'mdi:sofa': 'mdi:sofa',
            'mdi:lamp': 'mdi:lamp',
        });
    });

    it('stays undefined and retries when no domain icons come', async () => {
        getIcons.mockResolvedValueOnce({});
        haIcons.getEntityIcons('s1');
        await flush();
        expect(haIcons.getEntityIcons('s1')).toBeUndefined();

        getIcons.mockResolvedValueOnce({ light: {} });
        data.updateEntities('homeassistant/entities/s1', {});
        await flush();
        expect(haIcons.getEntityIcons('s1')?.components).toEqual({
            light: {},
        });
    });
});
