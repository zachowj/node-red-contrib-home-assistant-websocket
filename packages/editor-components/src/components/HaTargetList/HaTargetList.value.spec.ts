// @vitest-environment jsdom
import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';

import {
    entities,
    installFakeHaDataSource,
} from '../../test-helpers/fake-ha-data-source.js';
import type { NREditableList } from '../NREditableList/NREditableList.js';
import type { HaTargetList, Targets, TargetType } from './HaTargetList.js';

const load = () => import('./HaTargetList.js');

// jsdom lacks what the rows' pickers need
beforeAll(() => {
    vi.stubGlobal('CSS', { supports: () => false });
    for (const name of ['ResizeObserver', 'IntersectionObserver']) {
        vi.stubGlobal(
            name,
            class {
                observe() {}
                disconnect() {}
            },
        );
    }
    HTMLElement.prototype.showPopover = () => {};
    HTMLElement.prototype.hidePopover = () => {};
});

let fake: ReturnType<typeof installFakeHaDataSource>;

beforeEach(() => {
    fake = installFakeHaDataSource();
});
afterEach(() => {
    document.body.innerHTML = '';
});

async function settle(el: HaTargetList) {
    await el.updateComplete;
    const list = el.shadowRoot!.querySelector('ha-ws-editable-list')!;
    await list.updateComplete;
    await Promise.all(
        [...list.shadowRoot!.querySelectorAll('li.row > .content > *')].map(
            (child) => (child as NREditableList).updateComplete,
        ),
    );
}

async function mount(types: TargetType[], value: Targets) {
    await load();
    const el = document.createElement('ha-ws-target-list');
    const changes: Targets[] = [];
    el.addEventListener('change', (e) =>
        changes.push((e as CustomEvent<{ value: Targets }>).detail.value),
    );
    Object.assign(el, { serverId: 'one', types, value });
    document.body.append(el);
    await settle(el);
    return { el, changes };
}

const list = (el: HaTargetList) =>
    el.shadowRoot!.querySelector('ha-ws-editable-list')!.shadowRoot!;

const rows = (el: HaTargetList) => [...list(el).querySelectorAll('li.row')];

/** Each row as `[kind label, stored id or text]`. */
const shown = (el: HaTargetList) =>
    rows(el).map((row) => {
        const picker = row.querySelector<HTMLElement & { value: string }>(
            '[server-id]',
        );
        if (picker) {
            return [
                (picker as unknown as { label: string }).label,
                picker.value,
            ];
        }
        const input = row.querySelector('input')!;
        return [row.querySelector('label')!.textContent!.trim(), input.value];
    });

/** A user's pick in a row's picker. */
function pick(el: HaTargetList, index: number, value: string) {
    rows(el)
        [index].querySelector('[server-id]')!
        .dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value },
                bubbles: true,
                composed: true,
            }),
        );
}

function type(el: HaTargetList, index: number, text: string) {
    const input = rows(el)[index].querySelector('input')!;
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

const addButton = (el: HaTargetList, label: string) =>
    [...list(el).querySelectorAll<HTMLButtonElement>('button.add')].find(
        (button) => button.textContent!.includes(label),
    )!;

// From `examples/`: guides/action_node/door_sensor_tts.json
const EVENTS_STATE = {
    entity: [],
    substring: [],
    regex: ['sensor\\..+_door$'],
};
// cookbook/motion-triggered-light/example_02.json's wait-until, as migrated
const WAIT_UNTIL = {
    entity: ['sensor.motion'],
    substring: [],
    regex: [],
};
// guides/action_node/mustache_templates_01.json
const ACTION = {
    floor: [],
    area: ['75a88dfa58844f8aad752dde5bc51fc7'],
    device: [],
    entity: ['light.front_porch', 'light.garage', 'light.kitchen'],
    label: [],
};
// no example targets a device, so this one is made up
const DEVICE_ACTION = {
    floor: [],
    area: [],
    device: ['4f1c2a'],
    entity: ['{{payload.entity_id}}'],
    label: [],
};
const ACTION_TYPES: TargetType[] = [
    'entity',
    'device',
    'area',
    'floor',
    'label',
];
const ENTITY_TYPES: TargetType[] = ['entity', 'substring', 'regex'];

describe('ha-ws-target-list', () => {
    it.each([
        ['events-state', ENTITY_TYPES, EVENTS_STATE],
        ['wait-until', ENTITY_TYPES, WAIT_UNTIL],
        ['action', ACTION_TYPES, ACTION],
        ['action with a device', ACTION_TYPES, DEVICE_ACTION],
    ])(
        'saves the %s config unchanged after an edit is undone',
        async (_name, types, stored) => {
            const { el } = await mount(types, structuredClone(stored));
            addButton(el, `common.addKind.${types[0]}`).click();
            await settle(el);
            rows(el)
                .at(-1)!
                .querySelector<HTMLButtonElement>('.remove')!
                .click();
            await settle(el);

            const { cleanTargets } = await load();
            expect(cleanTargets(el.value, types)).toEqual(stored);
        },
    );

    it.each([
        ['events-state', ENTITY_TYPES, EVENTS_STATE],
        ['wait-until', ENTITY_TYPES, WAIT_UNTIL],
        ['action', ACTION_TYPES, ACTION],
        ['action with a device', ACTION_TYPES, DEVICE_ACTION],
        [
            'action, an old config without floors and labels',
            ACTION_TYPES,
            { area: [], device: ['4f1c2a'], entity: ['light.kitchen'] },
        ],
        [
            "a new events-state node's defaults",
            ENTITY_TYPES,
            { entity: [''], substring: [], regex: [] },
        ],
    ])('keeps the %s config as given', async (_name, types, stored) => {
        const value = structuredClone(stored);
        const { el, changes } = await mount(types, value);
        fake.set('one', 'entities', entities(['light.kitchen', 'Kitchen']));
        await settle(el);

        expect(el.value).toBe(value);
        expect(el.value).toEqual(stored);
        expect(changes).toEqual([]);
    });

    it('shows a row for each target, by kind, in stored order', async () => {
        const { el } = await mount(ACTION_TYPES, {
            area: ['kitchen'],
            device: ['4f1c2a'],
            entity: ['light.front_porch', '{{payload.entity_id}}'],
        });
        expect(shown(el)).toEqual([
            ['common.kind.area', 'kitchen'],
            ['common.kind.device', '4f1c2a'],
            ['common.kind.entity', 'light.front_porch'],
            ['common.kind.entity', '{{payload.entity_id}}'],
        ]);
        expect(
            rows(el).map((row) => row.querySelector('[server-id]')!.localName),
        ).toEqual([
            'ha-ws-area-selector',
            'ha-ws-device-selector',
            'ha-ws-entity-selector',
            'ha-ws-entity-selector',
        ]);
    });

    it('passes each kind its allowed ids, also when they change', async () => {
        const { el } = await mount(ACTION_TYPES, {
            area: ['kitchen'],
            entity: ['light.kitchen'],
        });
        const allowed = () =>
            rows(el).map(
                (row) =>
                    row.querySelector<
                        HTMLElement & { allowedIds?: readonly string[] }
                    >('[server-id]')!.allowedIds,
            );
        el.allowedIds = { area: [], entity: ['light.porch'] };
        await settle(el);
        expect(allowed()).toEqual([[], ['light.porch']]);
        el.allowedIds = undefined;
        await settle(el);
        expect(allowed()).toEqual([undefined, undefined]);
    });

    it('has one add button per type', async () => {
        const { el } = await mount(ENTITY_TYPES, {});
        expect(
            [...list(el).querySelectorAll('button.add')].map((b) =>
                b.textContent!.trim(),
            ),
        ).toEqual([
            '+ common.addKind.entity',
            '+ common.addKind.substring',
            '+ common.addKind.regex',
        ]);
    });

    it('groups a change by type, with every offered type present', async () => {
        const { el, changes } = await mount(ACTION_TYPES, {
            area: ['kitchen'],
            entity: ['light.one'],
        });

        addButton(el, 'common.addKind.label').click();
        await settle(el);
        pick(el, 2, 'night');

        expect(el.value).toEqual({
            entity: ['light.one'],
            device: [],
            area: ['kitchen'],
            floor: [],
            label: ['night'],
        });
        expect(changes).toHaveLength(2);
        expect(changes.at(-1)).toEqual(el.value);
    });

    it('keeps a new row where it was added', async () => {
        const { el } = await mount(ENTITY_TYPES, {
            entity: ['light.one'],
            substring: ['door'],
        });

        addButton(el, 'common.addKind.entity').click();
        await settle(el);
        pick(el, 2, 'light.two');
        await settle(el);

        expect(shown(el)).toEqual([
            ['common.kind.entity', 'light.one'],
            ['common.kind.substring', 'door'],
            ['common.kind.entity', 'light.two'],
        ]);
        expect(el.value.entity).toEqual(['light.one', 'light.two']);
    });

    it('takes typed text and removed rows', async () => {
        const { el } = await mount(ENTITY_TYPES, {
            entity: ['person.jason'],
            substring: ['binary_sensor.button_bedroom'],
            regex: [],
        });

        type(el, 1, 'button');
        await settle(el);
        expect(el.value.substring).toEqual(['button']);

        rows(el)[0].querySelector<HTMLButtonElement>('.remove')!.click();
        await settle(el);
        expect(el.value).toEqual({
            entity: [],
            substring: ['button'],
            regex: [],
        });
    });

    it('takes a value set by the node editor afresh, with no event', async () => {
        const { el, changes } = await mount(ENTITY_TYPES, WAIT_UNTIL);
        el.value = {};
        await settle(el);
        expect(shown(el)).toEqual([]);
        expect(el.value).toEqual({});
        expect(changes).toEqual([]);
    });

    it('takes a value set before the element is defined', async () => {
        vi.resetModules();
        const el = document.createElement('ha-ws-target-list-late');
        Object.assign(el, { value: WAIT_UNTIL });
        const { HaTargetList } = await import('./HaTargetList.js');
        customElements.define(
            'ha-ws-target-list-late',
            class extends HaTargetList {},
        );
        customElements.upgrade(el);
        expect((el as HaTargetList).value).toBe(WAIT_UNTIL);
    });
});

describe('the match preview', () => {
    async function open(el: HaTargetList, ...indexes: number[]) {
        for (const index of indexes) {
            rows(el)[index].querySelector('details')!.open = true;
        }
        // `toggle` fires in a later task
        await new Promise((resolve) => setTimeout(resolve));
        await settle(el);
        for (const matches of list(el).querySelectorAll(
            'ha-ws-entity-matches',
        )) {
            await matches.updateComplete;
            await matches.shadowRoot!.querySelector('ha-ws-listbox')!
                .updateComplete;
        }
    }

    const preview = (el: HaTargetList, index: number) => {
        const details = rows(el)[index].querySelector('details');
        return (
            details && {
                summary: details.querySelector('summary')!.textContent!.trim(),
                // jsdom has no layout, so the list renders no rows
                matches:
                    details
                        .querySelector('ha-ws-entity-matches')
                        ?.shadowRoot!.querySelector('ha-ws-listbox')!
                        .items.map((item) => item.value) ?? [],
            }
        );
    };

    beforeEach(() => {
        fake.set(
            'one',
            'entities',
            entities(
                ['sensor.front_door'],
                ['binary_sensor.back_door'],
                ['sensor.door_battery'],
                ['light.hall'],
            ),
        );
    });

    it('lists the ids a substring or a regex matches, sorted', async () => {
        const { el } = await mount(ENTITY_TYPES, {
            substring: ['_door'],
            regex: ['^sensor\\..+_door$'],
        });
        expect(preview(el, 0)!.matches).toEqual([]);

        await open(el, 0, 1);
        expect(preview(el, 0)).toEqual({
            summary: 'targets.matches',
            matches: ['binary_sensor.back_door', 'sensor.front_door'],
        });
        expect(preview(el, 1)!.matches).toEqual(['sensor.front_door']);
    });

    it('says when nothing matches, also for a broken regex', async () => {
        const { el } = await mount(ENTITY_TYPES, {
            substring: ['cellar'],
            regex: ['('],
        });
        for (const index of [0, 1]) {
            expect(preview(el, index)!.matches).toEqual([]);
            expect(rows(el)[index].textContent).toContain('targets.noMatches');
        }
    });

    it('stays open while its entry is typed', async () => {
        const { el } = await mount(ENTITY_TYPES, { substring: ['hall'] });
        await open(el, 0);
        type(el, 0, 'back');
        await open(el);
        expect(preview(el, 0)!.matches).toEqual(['binary_sensor.back_door']);
    });

    it('has none for an empty entry', async () => {
        const { el } = await mount(ENTITY_TYPES, { substring: [''] });
        expect(preview(el, 0)).toBeNull();
    });

    it('follows the data and the server', async () => {
        const { el } = await mount(ENTITY_TYPES, { substring: ['hall'] });
        await open(el, 0);
        fake.set('one', 'entities', entities(['switch.hall']));
        await settle(el);
        await open(el);
        expect(preview(el, 0)!.matches).toEqual(['switch.hall']);

        el.serverId = 'two';
        await settle(el);
        expect(preview(el, 0)).toBeNull();
        expect(fake.listenerCount('one', 'entities')).toBe(0);

        el.remove();
        expect(fake.listenerCount('two', 'entities')).toBe(0);
    });
});

describe('add controls', () => {
    const addLabels = (el: HaTargetList) => {
        const root = el.shadowRoot!.querySelector(
            'ha-ws-editable-list',
        )!.shadowRoot!;
        return [...root.querySelectorAll('button.add, .add button')].map((b) =>
            b.textContent!.trim(),
        );
    };

    it('gives one add button per kind without add-menu', async () => {
        const { el } = await mount(['entity', 'area'], {});
        const controls = (
            el as unknown as { _addControls: () => Record<string, unknown> }
        )._addControls();
        expect(controls.addMenu).toBeUndefined();
        expect(controls.addButtons).toHaveLength(2);
        expect(addLabels(el).length).toBeGreaterThan(0);
    });

    it('offers a menu of the kinds allowedIds leaves', async () => {
        const { el } = await mount(['entity', 'area', 'label'], {});
        el.addMenu = true;
        el.allowedIds = { area: [] };
        await settle(el);
        const controls = (
            el as unknown as {
                _addControls: () => {
                    addMenu?: { items: { value: string }[] };
                };
            }
        )._addControls();
        expect(controls.addMenu!.items.map((i) => i.value)).toEqual([
            'entity',
            'label',
        ]);
    });

    it('falls back to a plain button when one kind is left', async () => {
        const { el } = await mount(['entity', 'area'], {});
        el.addMenu = true;
        el.allowedIds = { area: [] };
        await settle(el);
        const controls = (
            el as unknown as {
                _addControls: () => {
                    addMenu?: unknown;
                    addButtons?: unknown[];
                };
            }
        )._addControls();
        expect(controls.addMenu).toBeUndefined();
        expect(controls.addButtons).toHaveLength(1);
    });

    it('gives a menu with no items when no kind is left', async () => {
        const { el } = await mount(['entity', 'area'], {});
        el.addMenu = true;
        el.allowedIds = { entity: [], area: [] };
        await settle(el);
        const controls = (
            el as unknown as {
                _addControls: () => {
                    addMenu?: { items: unknown[] };
                };
            }
        )._addControls();
        expect(controls.addMenu!.items).toEqual([]);
    });
});

describe('cleanTargets', () => {
    it('gives what the node saves: the offered types, deduped, no blanks', async () => {
        const { cleanTargets } = await load();
        expect(
            cleanTargets(
                {
                    entity: ['light.one', '', 'light.one'],
                    substring: [''],
                    area: ['kitchen'],
                },
                ENTITY_TYPES,
            ),
        ).toEqual({ entity: ['light.one'], substring: [], regex: [] });
    });
});
