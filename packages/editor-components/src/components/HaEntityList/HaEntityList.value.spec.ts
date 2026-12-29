// @vitest-environment jsdom
import './HaEntityList.js';

import { beforeEach, describe, expect, it } from 'vitest';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import type { HaEntitySelector } from '../HaSelector/HaEntitySelector.js';
import type { HaEntityList } from './HaEntityList.js';

const REQUIRED =
    'node-red-contrib-home-assistant-websocket/all:editor-components.common.required';

async function mount(markup: string, value: string[]) {
    document.body.innerHTML = markup;
    const list = document.body.firstElementChild as HaEntityList;
    const changes: string[][] = [];
    list.addEventListener('change', (e) =>
        changes.push((e as CustomEvent<{ value: string[] }>).detail.value),
    );
    list.value = value;
    await list.updateComplete;
    return { list, changes };
}

const rows = (list: HaEntityList) => [
    ...list.shadowRoot!.querySelectorAll<HaEntitySelector>(
        'ha-ws-entity-selector',
    ),
];

beforeEach(() => {
    Object.assign(globalThis, { RED: { _: (id: string) => id } });
    installFakeHaDataSource();
});

describe('ha-ws-entity-list', () => {
    it('shows an entity picker per id, and says nothing', async () => {
        const { list, changes } = await mount(
            '<ha-ws-entity-list domain="zone" item-label="Zone" server-id="one"></ha-ws-entity-list>',
            ['zone.home', ' zone.gone '],
        );

        expect(rows(list).map((row) => row.value)).toEqual([
            'zone.home',
            ' zone.gone ',
        ]);
        expect(rows(list)[0].getAttribute('domain')).toBe('zone');
        expect(rows(list)[0].label).toBe('Zone');
        expect(rows(list)[0].serverId).toBe('one');
        expect(changes).toEqual([]);
    });

    it('calls each picker an entity unless told otherwise', async () => {
        const { list } = await mount(
            '<ha-ws-entity-list></ha-ws-entity-list>',
            ['zone.home'],
        );

        expect(rows(list)[0].label).toBe(
            'node-red-contrib-home-assistant-websocket/all:editor-components.common.kind.entity',
        );
    });

    it('passes a new server on to its rows', async () => {
        const { list } = await mount(
            '<ha-ws-entity-list></ha-ws-entity-list>',
            ['zone.home'],
        );

        list.serverId = 'two';
        await list.updateComplete;

        expect(rows(list)[0].serverId).toBe('two');
    });

    it('takes what a row picks', async () => {
        const { list, changes } = await mount(
            '<ha-ws-entity-list></ha-ws-entity-list>',
            ['zone.home'],
        );

        rows(list)[0].dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value: 'zone.work' },
            }),
        );

        expect(changes).toEqual([['zone.work']]);
    });

    it('when required, says so while no id is picked', async () => {
        const { list } = await mount(
            '<ha-ws-entity-list required></ha-ws-entity-list>',
            [''],
        );

        expect(list.error).toBe(REQUIRED);
    });
});
