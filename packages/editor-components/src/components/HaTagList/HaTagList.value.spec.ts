// @vitest-environment jsdom
import './HaTagList.js';

import { beforeEach, describe, expect, it } from 'vitest';

import { installFakeHaDataSource } from '../../test-helpers/fake-ha-data-source.js';
import type { NRSelect } from '../NRSelect/NRSelect.js';
import type { HaTagList } from './HaTagList.js';

const KEY = 'node-red-contrib-home-assistant-websocket/all:editor-components';
const ALL = '__ALL_TAGS__';

let source: ReturnType<typeof installFakeHaDataSource>;

async function mount(props: Partial<HaTagList>) {
    const list = document.createElement('ha-ws-tag-list') as HaTagList;
    const changes: string[][] = [];
    list.addEventListener('change', (e) =>
        changes.push((e as CustomEvent<{ value: string[] }>).detail.value),
    );
    Object.assign(list, { allValue: ALL, serverId: 's1', ...props });
    document.body.append(list);
    await list.updateComplete;
    return { list, changes };
}

const shadow = <T extends Element>(list: HaTagList, selector: string) =>
    list.shadowRoot!.querySelector<T>(selector)!;

const selects = (list: HaTagList) => [
    ...list.shadowRoot!.querySelectorAll<NRSelect>('ha-ws-select'),
];

const options = (list: HaTagList) =>
    selects(list)[0].items.map((item) => {
        const { label, value } = item as { label: string; value: string };
        return [value, label];
    });

const alertShown = (list: HaTagList) => !shadow(list, 'ha-ws-alert[hidden]');

async function answer(list: HaTagList, serverId: string, ...names: string[]) {
    source.set(
        serverId,
        'tags',
        names.map((name) => ({ id: `id-${name}`, name })),
    );
    await list.updateComplete;
}

beforeEach(() => {
    Object.assign(globalThis, { RED: { _: (id: string) => id } });
    document.body.innerHTML = '';
    source = installFakeHaDataSource();
});

describe('ha-ws-tag-list', () => {
    it('shows a row per tag as it is, and says nothing', async () => {
        const value = ['gone', '', 'gone'];
        const { list, changes } = await mount({ value });
        await answer(list, 's1', 'a');

        expect(selects(list).map((select) => select.value)).toEqual(value);
        expect(list.value).toBe(value);
        expect(changes).toEqual([]);
    });

    it('offers all tags, then the tags by name or else id', async () => {
        const { list } = await mount({ value: [ALL] });
        source.set('s1', 'tags', [
            { id: 'zulu' },
            { id: '1', name: 'Yankee' },
            { id: '2', name: 'Alpha' },
        ]);
        await list.updateComplete;

        expect(options(list)).toEqual([
            [ALL, `${KEY}.tagList.allTags`],
            ['2', 'Alpha'],
            ['1', 'Yankee'],
            ['zulu', 'zulu'],
        ]);
    });

    it('adds a row for all tags, and reports picks and removals', async () => {
        const { list, changes } = await mount({ value: ['a'] });

        shadow<HTMLButtonElement>(list, '.add').click();
        await list.updateComplete;
        selects(list)[0].dispatchEvent(
            new CustomEvent('value-changed', { detail: { value: 'b' } }),
        );
        await list.updateComplete;
        shadow<HTMLButtonElement>(list, '.remove').click();

        expect(changes).toEqual([['a', ALL], ['b', ALL], [ALL]]);
    });

    it('loads the tags when it gets a server, and when that changes', async () => {
        const { list } = await mount({ serverId: '' });
        expect(source.loads).toEqual([]);

        list.serverId = 's1';
        await list.updateComplete;
        list.serverId = 's2';
        await list.updateComplete;
        await answer(list, 's2', 'b');

        expect(source.loads).toEqual([
            { serverId: 's1', kind: 'tags', update: false },
            { serverId: 's2', kind: 'tags', update: false },
        ]);
    });

    it('loads again for each new list', async () => {
        const first = await mount({});
        await answer(first.list, 's1', 'a');
        document.body.innerHTML = '';
        await mount({});

        expect(source.loads).toHaveLength(2);
    });

    it('has Home Assistant read the tags again on refresh', async () => {
        const { list, changes } = await mount({ value: [ALL] });
        await answer(list, 's1', 'old');

        shadow<HTMLButtonElement>(list, '.refresh').click();
        await list.updateComplete;

        expect(source.loads.at(-1)).toEqual({
            serverId: 's1',
            kind: 'tags',
            update: true,
        });
        expect(options(list)).toHaveLength(2);
        expect(changes).toEqual([]);
    });

    it('has nothing to refresh without a server', async () => {
        const { list } = await mount({ serverId: '' });

        shadow<HTMLButtonElement>(list, '.refresh').click();

        expect(source.loads).toEqual([]);
    });

    it('says no tags were found only once an empty answer arrives', async () => {
        const { list } = await mount({});
        expect(alertShown(list)).toBe(false);

        await answer(list, 's1');
        expect(alertShown(list)).toBe(true);
        expect(shadow(list, 'ha-ws-alert').textContent?.trim()).toBe(
            `${KEY}.tagList.noTags`,
        );

        await answer(list, 's1', 'a');
        expect(alertShown(list)).toBe(false);
    });

    it.each([
        ['no rows', [], `${KEY}.common.required`],
        ['only a blank row', [''], `${KEY}.common.required`],
        ['a tag', [ALL], ''],
    ])('when required, checks a list with %s', async (_name, value, error) => {
        const { list } = await mount({ value, required: true });

        expect(list.error).toBe(error);
    });
});
