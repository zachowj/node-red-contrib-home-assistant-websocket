// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type {
    BaseCondition,
    ConditionNode,
    LogicalCondition,
} from '../../utils/condition-utils.js';
import type { HaConditionsEditor } from './HaConditionsEditor.js';

let BUILTIN: typeof import('./HaConditionsEditor.js').BUILTIN_CONDITION_TYPES;

beforeAll(async () => {
    installRedTranslate();
    // jsdom has none, and the listboxes watch their own size
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            disconnect() {}
        },
    );
    ({ BUILTIN_CONDITION_TYPES: BUILTIN } =
        await import('./HaConditionsEditor.js'));
});

const leaf = (value: string): BaseCondition => ({
    condition: 'context',
    property: 'payload',
    propertyType: 'msg',
    logic: 'is',
    values: [{ value, valueType: 'str' }],
});

const tree = (...conditions: ConditionNode[]): LogicalCondition => ({
    condition: 'and',
    conditions,
});

async function mount(conditions?: ConditionNode) {
    const el = document.createElement(
        'ha-ws-conditions-editor',
    ) as HaConditionsEditor;
    el.conditionTypes = [BUILTIN.entity, BUILTIN.context];
    el.conditions = conditions;
    const emitted: ConditionNode[] = [];
    el.addEventListener('conditions-changed', (e) =>
        emitted.push((e as CustomEvent).detail.conditions),
    );
    document.body.append(el);
    await el.updateComplete;
    return { el, emitted };
}

/** The `select` of the nth schema field with this label. */
const select = (el: HaConditionsEditor, label: string) =>
    [...el.shadowRoot!.querySelectorAll('.condition-field')]
        .find((f) => f.querySelector('label')?.textContent?.trim() === label)!
        .querySelector('select')!;

function pick(input: HTMLSelectElement, value: string) {
    input.value = value;
    input.dispatchEvent(new Event('change'));
}

/** As the typed input reports a keystroke. */
function type(el: HaConditionsEditor, index: number, value: string) {
    el.shadowRoot!.querySelectorAll('ha-ws-typed-input')[index].dispatchEvent(
        new CustomEvent('value-changed', { detail: { type: 'str', value } }),
    );
}

describe('ha-ws-conditions-editor value contract', () => {
    it('reads back the tree it was given, without events', async () => {
        const { el, emitted } = await mount(tree(leaf('a')));

        expect(el.value).toEqual(tree(leaf('a')));
        expect(emitted).toEqual([]);
    });

    it('has no value when it was given none and nothing was added', async () => {
        const { el } = await mount();

        expect(el.value).toBeUndefined();
    });

    it('reads a tree set on it before it has rendered again', async () => {
        const { el } = await mount(tree(leaf('a')));

        el.value = tree(leaf('b'));

        expect(el.value).toEqual(tree(leaf('b')));
    });

    it('reads and reports what the user types at once', async () => {
        const { el, emitted } = await mount(tree(leaf('a')));

        // [0] is the property, [1] the value
        type(el, 1, 'typed');

        expect(el.value).toEqual(tree(leaf('typed')));
        expect(emitted).toEqual([tree(leaf('typed'))]);
    });

    it('stores the property an added entity condition shows', async () => {
        const { el, emitted } = await mount(tree());

        (
            el as unknown as {
                _addConditionOfType(path: number[], type: string): void;
            }
        )._addConditionOfType([], 'entity');

        expect((emitted[0] as LogicalCondition).conditions[0]).toMatchObject({
            property: 'state',
        });
    });

    it('gives each value an operator adds its own object', async () => {
        const custom = {
            value: 'ranged',
            label: 'Ranged',
            fields: [
                {
                    type: 'select' as const,
                    key: 'logic' as const,
                    label: 'Logic',
                    options: [
                        { value: 'is', label: 'is' },
                        { value: 'between', label: 'between' },
                    ],
                },
            ],
        };
        const { el, emitted } = await mount(
            tree({
                condition: 'ranged',
                property: '',
                logic: 'is',
                values: [],
            }),
        );
        el.conditionTypes = [custom];
        await el.updateComplete;

        pick(select(el, 'Logic'), 'between');

        const [{ values }] = (emitted[0] as LogicalCondition)
            .conditions as BaseCondition[];
        expect(values).toHaveLength(2);
        expect(values![0]).not.toBe(values![1]);
    });
});
