// @vitest-environment jsdom
/* eslint-disable vitest/expect-expect -- `unchanged()` asserts */
import jQuery from 'jquery';
import jsonata from 'jsonata';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import type { NRTypedInput, TypedInputType } from './NRTypedInput.js';

// Not imported statically: the first test needs the element before it's defined
const load = () => import('./NRTypedInput.js');

const events: unknown[] = [];
const record = (e: Event) => events.push((e as CustomEvent).detail ?? e.type);

function create(props: Partial<NRTypedInput> = {}): NRTypedInput {
    const el = document.createElement('ha-ws-typed-input') as NRTypedInput;
    Object.assign(el, props);
    el.addEventListener('value-changed', record);
    el.addEventListener('change', record);
    return el;
}

async function mount(props: Partial<NRTypedInput>): Promise<NRTypedInput> {
    const el = create(props);
    document.body.append(el);
    await el.updateComplete;
    return el;
}

const shadow = <T extends Element = HTMLElement>(
    el: Element,
    selector: string,
) => el.shadowRoot!.querySelector<T>(selector);

const typeItems = (el: NRTypedInput) =>
    shadow<HTMLElement & { items: { value: string; label: string }[] }>(
        el,
        'ha-ws-select.type-select',
    )!.items;

const HABOOL: TypedInputType = {
    value: 'habool',
    label: 'Home Assistant boolean',
    hasValue: false,
};

const valueEvents = () => events.filter((e) => typeof e === 'object');

/** `window.RED`, which `installRedTranslate` creates. */
const red = () => (window as unknown as { RED: Record<string, unknown> }).RED;

/** What a user picking `value` in one of the field's selects sends. */
async function pick(el: NRTypedInput, selector: string, value: string) {
    shadow(el, selector)!.dispatchEvent(
        new CustomEvent('value-changed', {
            detail: { value },
            bubbles: true,
            composed: true,
        }),
    );
    await el.updateComplete;
}

/** The completions the field's combobox lists for `query`. */
const complete = (el: NRTypedInput, query: string) =>
    shadow<
        HTMLElement & {
            search: (
                q: string,
            ) => Promise<
                { value: string; label: string; description?: string }[]
            >;
        }
    >(el, 'ha-ws-combobox')!.search(query);

const optionItems = (el: NRTypedInput) =>
    shadow<HTMLElement & { value: string; items: { value: string }[] }>(
        el,
        'ha-ws-select.option-select',
    )!;

const errorText = (el: NRTypedInput) =>
    shadow(el, '.error-tooltip')?.textContent ?? '';

beforeAll(() => {
    installRedTranslate();
    (window as unknown as { jsonata?: typeof jsonata }).jsonata = jsonata;
    // jsdom has none; the listbox inside ha-ws-select creates one
    globalThis.ResizeObserver ??= class {
        observe() {}
        unobserve() {}
        disconnect() {}
    };
});

afterEach(() => {
    document.body.innerHTML = '';
    events.length = 0;
    for (const key of Object.keys(red())) {
        if (key !== '_') delete red()[key];
    }
});

describe('set before the element is defined', () => {
    it('reads back a .val() and a type right after upgrade', async () => {
        const el = create();
        document.body.append(el);
        jQuery(el).val('not-an-option');
        el.type = 'bool';
        expect(customElements.get('ha-ws-typed-input')).toBeUndefined();

        await load();

        expect(jQuery(el).val()).toBe('not-an-option');
        expect(el.type).toBe('bool');
        await el.updateComplete;
        expect(el.value).toBe('not-an-option');
        expect(el.type).toBe('bool');
        expect(events).toEqual([]);
    });
});

describe('the value contract', () => {
    beforeAll(load);

    async function unchanged(el: NRTypedInput, type: string, value: string) {
        await el.updateComplete;
        expect(el.type).toBe(type);
        expect(el.value).toBe(value);
        expect(el.getValue()).toBe(value);
        expect(events).toEqual([]);
    }

    it('keeps an unknown type and shows it as unavailable', async () => {
        const el = await mount({
            types: ['str', 'num'],
            type: 'gone',
            value: 'abc',
        });
        await unchanged(el, 'gone', 'abc');
        expect(typeItems(el)[0]).toMatchObject({
            value: 'gone',
            label: 'gone (unavailable)',
        });
        expect(shadow<HTMLInputElement>(el, 'input#input')!.value).toBe('abc');
    });

    it('offers the type picker for an unknown type when only one type is allowed', async () => {
        const el = await mount({ types: ['num'], type: 'str', value: 'abc' });
        await unchanged(el, 'str', 'abc');
        expect(typeItems(el).map((i) => i.value)).toEqual(['str', 'num']);
    });

    it('keeps a disallowed type with its value', async () => {
        const el = await mount({
            types: ['str', 'num'],
            type: 'bool',
            value: 'true',
        });
        await unchanged(el, 'bool', 'true');
        expect(typeItems(el)[0].value).toBe('bool');
    });

    it('keeps a value that is not among the options', async () => {
        const el = await mount({ types: ['bool'], type: 'bool', value: '' });
        await unchanged(el, 'bool', '');
    });

    it("keeps date '' (milliseconds since epoch)", async () => {
        const el = await mount({ types: ['date'], type: 'date', value: '' });
        await unchanged(el, 'date', '');
        const select = shadow<
            HTMLElement & {
                value: string;
                items: { value: string; label: string }[];
            }
        >(el, 'ha-ws-select.option-select')!;
        expect(select.value).toBe('');
        expect(select.items[0]).toMatchObject({
            value: '',
            label: 'milliseconds since epoch',
        });
    });

    it('keeps the value of a custom type', async () => {
        const el = await mount({
            types: [HABOOL, 'str'],
            type: 'habool',
            value: 'leftover',
        });
        await unchanged(el, 'habool', 'leftover');
    });

    it('keeps an empty value', async () => {
        const el = await mount({ types: ['num'], type: 'num', value: '' });
        await unchanged(el, 'num', '');
    });

    it('rewrites nothing when types change', async () => {
        const el = await mount({
            types: ['str', 'bool'],
            type: 'bool',
            value: 'false',
        });
        el.types = ['num', 'str'];
        await unchanged(el, 'bool', 'false');
        el.types = ['bool'];
        await unchanged(el, 'bool', 'false');
    });

    it('takes a type and value set by the node editor as they are', async () => {
        const el = await mount({ types: ['str', 'bool'], value: 'abc' });
        el.type = 'bool';
        await unchanged(el, 'bool', 'abc');
        el.setValue('x', 'gone');
        await unchanged(el, 'gone', 'x');
    });
});

describe('scalar binding', () => {
    beforeAll(load);

    const typeInput = () =>
        document.querySelector<HTMLInputElement>('#node-input-valueType')!;

    async function fill() {
        document.body.innerHTML = `<ha-ws-typed-input
            id="node-input-value" type-field="valueType"></ha-ws-typed-input>`;
        const el = document.querySelector<NRTypedInput>('ha-ws-typed-input')!;
        el.addEventListener('value-changed', record);
        // Node-RED fills the fields synchronously, before the first render
        jQuery('#node-input-value').val('12');
        jQuery('#node-input-valueType').val('num');
        await el.updateComplete;
        return el;
    }

    it('works with .val() on the host and on the hidden type input', async () => {
        const el = await fill();
        expect(typeInput().type).toBe('hidden');
        expect(jQuery('#node-input-value').val()).toBe('12');
        expect(jQuery('#node-input-valueType').val()).toBe('num');
        expect(el.type).toBe('num');
        expect(events).toEqual([]);
    });

    it('keeps the hidden input in step with the type', async () => {
        const el = await fill();
        el.type = 'str';
        expect(jQuery('#node-input-valueType').val()).toBe('str');
    });

    it('hands the hidden input to a replacement element', async () => {
        const old = await fill();
        const next = document.createElement(
            'ha-ws-typed-input',
        ) as NRTypedInput;
        next.typeField = 'valueType';
        next.setAttribute('type-field', 'valueType');
        next.type = 'bool';
        old.replaceWith(next);
        await next.updateComplete;
        expect(jQuery('#node-input-valueType').val()).toBe('bool');
        jQuery('#node-input-valueType').val('str');
        expect(next.type).toBe('str');
    });

    it('adopts a hidden input that is already in the markup', async () => {
        document.body.innerHTML = `
            <input type="hidden" id="node-input-valueType" value="num" />
            <ha-ws-typed-input type-field="valueType"></ha-ws-typed-input>`;
        const el = document.querySelector<NRTypedInput>('ha-ws-typed-input')!;
        await el.updateComplete;
        expect(el.type).toBe('num');
        expect(document.querySelectorAll('input')).toHaveLength(1);
        expect(jQuery('#node-input-valueType').val()).toBe('num');
    });
});

describe('the built-in types', () => {
    it("have Node-RED's icons", async () => {
        await load();
        const el = await mount({
            types: ['str', 'num', 'bool', 'json', 'jsonata', 'env', 'date'],
        });
        const icons = (
            typeItems(el) as unknown as { value: string; icon: string }[]
        ).map((item) => item.icon);
        for (const icon of icons.slice(0, -1)) {
            expect(icon).toContain('class="nr-type-icon"');
        }
        // Node-RED's own is a Font Awesome one, drawn as SVG
        expect(icons.at(-1)).toBe(FA_ICONS.clock);
    });
});

describe('allow-blank', () => {
    beforeAll(load);

    it.each(['json', 'num', 'jsonata'])(
        'accepts an empty %s value',
        async (type) => {
            const el = await mount({ types: [type], allowBlank: true });
            el.type = type;
            await el.updateComplete;
            expect(el.validate()).toBe(true);
        },
    );

    it('still rejects a value that is wrong', async () => {
        const el = await mount({ types: ['json'], allowBlank: true });
        el.setValue('{', 'json');
        await el.updateComplete;
        expect(el.validate()).toBe(false);
    });

    it('is off unless asked for', async () => {
        const el = await mount({ types: ['json'] });
        el.type = 'json';
        await el.updateComplete;
        expect(el.validate()).toBe(false);
    });
});

describe('the only type of a field', () => {
    beforeAll(load);

    const name = async (type: TypedInputType) => {
        const el = await mount({ types: [type], type: type.value });
        return shadow(el, '.type-select span:last-of-type')!;
    };

    it('is named by its icon alone when it has one', async () => {
        const label = await name({
            value: 'custom',
            label: 'Custom',
            icon: FA_ICONS.clock,
        });
        expect(label.className).toBe('sr-only');
        expect(label.textContent).toBe('Custom');
    });

    it.each([
        ['has no icon', {}],
        ['asks for it', { icon: FA_ICONS.clock, showLabel: true }],
        ['has no control', { icon: FA_ICONS.clock, hasValue: false }],
    ])('shows its name when it %s', async (_, extra) => {
        const label = await name({
            value: 'custom',
            label: 'Custom',
            ...extra,
        });
        expect(label.className).toBe('type-label');
    });
});

describe('JSON validation', () => {
    beforeAll(load);

    const valid = async (value: string, props: Partial<NRTypedInput> = {}) => {
        const el = await mount({ type: 'json', value, ...props });
        return el.validate();
    };

    // eslint-disable-next-line no-template-curly-in-string
    it.each(['${ENV}', '$(ENV_2)', '${my-var.name}'])(
        'accepts %s, which Node-RED fills in',
        async (value) => {
            expect(await valid(value)).toBe(true);
        },
    );

    it('rejects an environment variable inside broken JSON', async () => {
        // eslint-disable-next-line no-template-curly-in-string
        expect(await valid('{"a": ${ENV}')).toBe(false);
    });

    it.each(['{"a": {{payload}}}', '{"a": <% payload %>}', '{{payload}}'])(
        'accepts %s only with templates allowed',
        async (value) => {
            expect(await valid(value)).toBe(false);
            expect(await valid(value, { allowTemplates: true })).toBe(true);
        },
    );

    it('rejects broken JSON without tags with templates allowed', async () => {
        expect(await valid('{"a": }', { allowTemplates: true })).toBe(false);
    });
});

describe('credential type', () => {
    beforeAll(load);

    const credBtns = (el: NRTypedInput) => [
        ...el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.cred-btn'),
    ];

    it('shows a stored credential masked, with only an edit button', async () => {
        const el = await mount({
            types: ['cred'],
            type: 'cred',
            value: '__PWRD__',
        });
        expect(shadow(el, '.cred-masked')).not.toBeNull();
        expect(shadow(el, 'input#input')).toBeNull();
        expect(credBtns(el)).toHaveLength(1);
    });

    it('edits: clears the value, shows the input, then cancels back to the mask', async () => {
        const el = await mount({
            types: ['cred'],
            type: 'cred',
            value: '__PWRD__',
        });
        credBtns(el)[0].click();
        await el.updateComplete;
        expect(el.value).toBe('');
        expect(shadow(el, '.cred-masked')).toBeNull();
        expect(shadow<HTMLInputElement>(el, 'input#input')!.type).toBe(
            'password',
        );
        // toggle and cancel buttons
        expect(credBtns(el)).toHaveLength(2);

        credBtns(el)[1].click();
        await el.updateComplete;
        expect(el.value).toBe('__PWRD__');
        expect(shadow(el, '.cred-masked')).not.toBeNull();
        expect(valueEvents()).toEqual([
            { type: 'cred', value: '' },
            { type: 'cred', value: '__PWRD__' },
        ]);
    });

    it('toggles password visibility and resets it when the type changes', async () => {
        const el = await mount({
            types: ['cred', 'str'],
            type: 'cred',
            value: 'secret',
        });
        const input = () => shadow<HTMLInputElement>(el, 'input#input')!;
        expect(input().type).toBe('password');
        credBtns(el)[0].click();
        await el.updateComplete;
        expect(input().type).toBe('text');
        credBtns(el)[0].click();
        await el.updateComplete;
        expect(input().type).toBe('password');

        credBtns(el)[0].click();
        await el.updateComplete;
        el.type = 'str';
        await el.updateComplete;
        el.type = 'cred';
        await el.updateComplete;
        expect(input().type).toBe('password');
    });

    it('disables the buttons when the field is disabled', async () => {
        const el = await mount({
            types: ['cred'],
            type: 'cred',
            value: '__PWRD__',
            disabled: true,
        });
        expect(credBtns(el)[0].disabled).toBe(true);
    });
});

describe('option types', () => {
    beforeAll(load);

    const MULTI: TypedInputType = {
        value: 'multi',
        label: 'Multi',
        options: [
            { value: 'a', label: 'A' },
            { value: 'b', label: 'B' },
            { value: 'c', label: 'C' },
        ],
        multiple: true,
        hasValue: false,
    };
    const boxes = (el: NRTypedInput) => [
        ...el.shadowRoot!.querySelectorAll<HTMLInputElement>(
            '.multi-select input[type=checkbox]',
        ),
    ];
    const click = async (el: NRTypedInput, i: number) => {
        boxes(el)[i].click();
        await el.updateComplete;
    };

    it('shows the stored options of a multiple type as checked', async () => {
        const el = await mount({ types: [MULTI], type: 'multi', value: 'a,c' });
        expect(boxes(el).map((b) => b.checked)).toEqual([true, false, true]);
    });

    it('adds and removes options, keeping others as stored', async () => {
        const el = await mount({ types: [MULTI], type: 'multi', value: 'a' });
        await click(el, 2);
        expect(el.value).toBe('a,c');
        await click(el, 1);
        expect(el.value).toBe('a,c,b');
        await click(el, 0);
        expect(el.value).toBe('c,b');
        expect(valueEvents().at(-1)).toEqual({ type: 'multi', value: 'c,b' });
    });

    it('drops an empty value when the first option is checked', async () => {
        const el = await mount({ types: [MULTI], type: 'multi', value: '' });
        await click(el, 1);
        expect(el.value).toBe('b');
    });

    it('picks the value of an option-only type from its select', async () => {
        const el = await mount({
            types: [
                {
                    value: 'pick',
                    label: 'Pick',
                    options: ['x', 'y'],
                    hasValue: false,
                },
            ],
            type: 'pick',
            value: 'x',
        });
        const select = shadow(el, 'ha-ws-select.option-select')!;
        select.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value: 'y' },
                bubbles: true,
                composed: true,
            }),
        );
        await el.updateComplete;
        expect(el.value).toBe('y');
        expect(valueEvents()).toEqual([{ type: 'pick', value: 'y' }]);
    });

    it('switches type to the first option of an option type and back', async () => {
        const el = await mount({
            types: [
                'str',
                {
                    value: 'pick',
                    label: 'Pick',
                    options: ['x', 'y'],
                    hasValue: false,
                },
            ],
            type: 'str',
            value: 'hello',
        });
        const typeSelect = shadow(el, 'ha-ws-select.type-select')!;
        const pick = async (value: string) => {
            typeSelect.dispatchEvent(
                new CustomEvent('value-changed', {
                    detail: { value },
                    bubbles: true,
                    composed: true,
                }),
            );
            await el.updateComplete;
        };
        await pick('pick');
        expect(el.type).toBe('pick');
        expect(el.value).toBe('x');
        await pick('str');
        expect(el.type).toBe('str');
        expect(el.value).toBe('hello');
        // an unknown type is ignored
        await pick('nope');
        expect(el.type).toBe('str');
    });
});

describe('expand', () => {
    beforeAll(load);

    const expandBtn = (el: NRTypedInput) =>
        shadow<HTMLButtonElement>(el, '.expand-button')!;

    it('calls an expand function with a value accessor bound to the field', async () => {
        let seen: string | void = '';
        const el = await mount({
            types: [
                {
                    value: 'ex',
                    label: 'Ex',
                    expand(this: { value: (v?: string) => string | void }) {
                        seen = this.value();
                        this.value('changed');
                    },
                },
            ],
            type: 'ex',
            value: 'orig',
        });
        expandBtn(el).click();
        await el.updateComplete;
        expect(seen).toBe('orig');
        expect(el.value).toBe('changed');
        expect(valueEvents()).toEqual([{ type: 'ex', value: 'changed' }]);
    });

    it('hands the element to an expand content callback', async () => {
        let got: unknown;
        const el = await mount({
            types: [
                {
                    value: 'ex',
                    label: 'Ex',
                    expand: { content: (c: HTMLElement) => (got = c) },
                },
            ],
            type: 'ex',
            value: '',
        });
        expandBtn(el).click();
        expect(got).toBe(el);
    });

    it('has no expand button for a type without one', async () => {
        const el = await mount({ types: ['str'], type: 'str', value: '' });
        expect(expandBtn(el)).toBeNull();
    });

    it('does nothing when disabled', async () => {
        let called = false;
        const el = await mount({
            types: [
                {
                    value: 'ex',
                    label: 'Ex',
                    expand: () => {
                        called = true;
                    },
                },
            ],
            type: 'ex',
            value: '',
            disabled: true,
        });
        // a disabled button swallows clicks; call the handler directly too
        expandBtn(el).click();
        (el as unknown as { _handleExpand: () => void })._handleExpand();
        expect(called).toBe(false);
    });
});

describe('text input and setValue', () => {
    beforeAll(load);

    it('emits the typed text', async () => {
        const el = await mount({ types: ['str'], type: 'str', value: '' });
        const input = shadow<HTMLInputElement>(el, 'input#input')!;
        input.value = 'abc';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await el.updateComplete;
        expect(el.value).toBe('abc');
        expect(valueEvents()).toEqual([{ type: 'str', value: 'abc' }]);
    });

    it('takes a value from a combobox change', async () => {
        const el = await mount({
            types: [
                {
                    value: 'ac',
                    label: 'Ac',
                    autoComplete: async () => [],
                },
            ],
            type: 'ac',
            value: '',
        });
        shadow(el, 'ha-ws-combobox')!.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value: 'zz' },
                bubbles: true,
                composed: true,
            }),
        );
        await el.updateComplete;
        expect(el.value).toBe('zz');
        expect(valueEvents()).toEqual([{ type: 'ac', value: 'zz' }]);
    });

    it('setValue without a type keeps the type; with an unknown type keeps value', async () => {
        const el = await mount({
            types: ['str', 'num'],
            type: 'num',
            value: '1',
        });
        el.setValue('2');
        await el.updateComplete;
        expect(el.type).toBe('num');
        expect(el.getValue()).toBe('2');
        el.setValue('v', 'mystery');
        await el.updateComplete;
        expect(el.type).toBe('mystery');
        expect(el.getValue()).toBe('v');
        expect(events).toEqual([]);
    });

    it('getValue uses the export function of a type', async () => {
        const el = await mount({
            types: [
                {
                    value: 'ex',
                    label: 'Ex',
                    export: (v: string) => `<${v}>`,
                } as TypedInputType,
            ],
            type: 'ex',
            value: 'q',
        });
        expect(el.getValue()).toBe('<q>');
        expect(el.value).toBe('q');
    });
});

describe('initialValue', () => {
    beforeAll(load);

    it.each<[string, string | TypedInputType, string]>([
        ['an unknown type', 'nope', ''],
        ['a type the user types into', 'str', ''],
        ['the first option of an option type', 'bool', 'true'],
        [
            'a list default, joined',
            { value: 'm', label: 'M', default: ['a', 'b'] },
            'a,b',
        ],
        ['a default', { value: 'd', label: 'D', default: 'x' }, 'x'],
        [
            'the first of options from a function',
            { value: 'f', label: 'F', options: () => [{ value: 'y' }] },
            'y',
        ],
        [
            'the first of options given as strings',
            {
                value: 's',
                label: 'S',
                options: ['z'] as unknown as TypedInputType['options'],
            },
            'z',
        ],
    ])('is %s', async (_, type, expected) => {
        const { NRTypedInput } = await load();
        expect(NRTypedInput.initialValue(type)).toBe(expected);
    });
});

describe('msg', () => {
    beforeAll(load);

    it('completes properties closest first, with the nodes that set them', async () => {
        const el = await mount({ types: ['msg'], type: 'msg', value: '' });
        expect(await complete(el, 'TOPIC')).toEqual([
            {
                value: 'topic',
                label: 'topic',
                description: 'mqtt, inject, rbe',
            },
            { value: 'responseTopic', label: 'responseTopic' },
        ]);
        expect((await complete(el, 'source')).map((c) => c.value)).toEqual([
            'error.source',
            'error.source.id',
            'error.source.type',
            'error.source.name',
            'status.source',
            'status.source.type',
            'status.source.id',
            'status.source.name',
        ]);
    });

    it.each([
        ['', ''],
        ['payload.a[0]', ''],
        ['.payload', 'Invalid property expression'],
        ['payload.', 'Invalid property expression'],
        ['a..b', 'Invalid property expression'],
        ['a[0', 'Invalid property expression'],
    ])('validates %j', async (value, error) => {
        const el = await mount({ types: ['msg'], type: 'msg', value });
        expect(errorText(el)).toBe(error);
        expect(el.validate()).toBe(error === '');
    });
});

describe('global context', () => {
    beforeAll(load);

    it('splits the store from the key and joins them as typed', async () => {
        const { NRTypedInput } = await load();
        NRTypedInput.setSettings({
            context: { stores: ['default', 'memory'], default: 'default' },
        });
        const el = await mount({
            types: ['global'],
            type: 'global',
            value: '#:(memory)::a',
        });
        const input = shadow<HTMLInputElement>(el, 'input#input')!;
        expect(input.value).toBe('a');
        expect(optionItems(el).value).toBe('memory');
        expect(shadow(el, '.context-label')!.textContent).toBe('memory');

        input.value = 'b';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await el.updateComplete;
        expect(el.value).toBe('#:(memory)::b');

        // the default store is left out of the value
        await pick(el, 'ha-ws-select.option-select', 'default');
        expect(el.value).toBe('b');
        expect(valueEvents()).toEqual([
            { type: 'global', value: '#:(memory)::b' },
            { type: 'global', value: 'b' },
        ]);
    });

    it('lists the default store first, then the others by name', async () => {
        red().settings = {
            context: {
                stores: ['zeta', 'default', 'alpha'],
                default: 'default',
            },
        };
        const el = await mount({ types: ['global'], type: 'global' });
        expect(optionItems(el).items.map((i) => i.value)).toEqual([
            'default',
            'alpha',
            'zeta',
        ]);
    });

    it('keeps a plain key without stores', async () => {
        const el = await mount({
            types: ['global'],
            type: 'global',
            value: 'x',
        });
        expect(shadow(el, 'ha-ws-select.option-select')).toBeNull();
        const input = shadow<HTMLInputElement>(el, 'input#input')!;
        input.value = 'y';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await el.updateComplete;
        expect(el.value).toBe('y');
        expect(el.validate()).toBe(true);
    });

    it('starts on the default store when picked from another type', async () => {
        red().settings = {
            context: { stores: ['default', 'memory'], default: 'default' },
        };
        const el = await mount({
            types: ['str', 'flow'],
            type: 'str',
            value: 'k',
        });
        await pick(el, 'ha-ws-select.type-select', 'flow');
        expect(el.type).toBe('flow');
        expect(el.value).toBe('k');
        expect(optionItems(el).value).toBe('default');
    });
});

describe('a type with both a value and options', () => {
    beforeAll(load);

    it('emits a change when its option is picked', async () => {
        const el = await mount({
            types: [
                {
                    value: 'unit',
                    label: 'Unit',
                    hasValue: true,
                    options: [{ value: 'kg' }, { value: 'lb' }],
                },
            ],
            type: 'unit',
            value: '5',
        });
        await pick(el, 'ha-ws-select.option-select', 'lb');
        expect(el.value).toBe('5');
        expect(valueEvents()).toEqual([{ type: 'unit', value: '5' }]);
    });
});

describe('validation messages', () => {
    beforeAll(load);

    const message = async (type: string | TypedInputType, value: string) => {
        const name = typeof type === 'string' ? type : type.value;
        const el = await mount({ types: [type], type: name, value });
        return errorText(el);
    };

    it.each([
        ['$contains(payload, /\\(/)', ''],
        ["payload /* don't */", ''],
        ['$string("a\\"(")', ''],
        ["'a(b'", ''],
        ['(a)[0]{"b": 1}', ''],
        ['', ''],
        ['   ', ''],
        ['a)', 'Invalid expression'],
        ['(payload]', 'Invalid expression'],
        ['$a +', 'Invalid expression'],
        ['"abc', 'Invalid expression'],
        ['(a', 'Invalid expression'],
    ])('checks the JSONata %s', async (value, error) => {
        expect(await message('jsonata', value)).toBe(error);
    });

    it('shows no error when no JSONata parser is available', async () => {
        const w = window as unknown as { jsonata?: typeof jsonata };
        const saved = w.jsonata;
        delete w.jsonata;
        try {
            expect(await message('jsonata', '$a +')).toBe('');
        } finally {
            w.jsonata = saved;
        }
    });

    it('rejects a number that is not one', async () => {
        expect(await message('num', '1x')).toBe('Invalid number');
        expect(await message('num', '1.5')).toBe('');
    });

    it('tests a pattern', async () => {
        const digits = { value: 'd', label: 'D', validate: /^\d+$/ };
        expect(await message(digits, 'abc')).toBe('Invalid format');
        expect(await message(digits, '12')).toBe('');
    });

    it('names a value a validate function turns down', async () => {
        const never = { value: 'n', label: 'N', validate: () => false };
        expect(await message(never, 'x')).toBe('Invalid value');
    });
});

describe("Node-RED's editors", () => {
    beforeAll(load);

    const expand = async (el: NRTypedInput) => {
        shadow<HTMLButtonElement>(el, '.expand-button')!.click();
        await el.updateComplete;
    };

    function stubEditor(name: 'editJSON' | 'editExpression' | 'editBuffer') {
        const edit = vi.fn();
        red().editor = {
            [name]: edit,
            generateViewStateId: (prefix: string, _: unknown, type: string) =>
                `${prefix}/${type}`,
        };
        return edit;
    }

    /** The options the editor was opened with. */
    const opened = (edit: ReturnType<typeof vi.fn>) =>
        edit.mock.calls[0][0] as {
            value: string;
            stateId: string;
            focus: boolean;
            complete: (v: string) => void;
        };

    it('edits JSON pretty-printed and stores it compact', async () => {
        const edit = stubEditor('editJSON');
        const el = await mount({
            types: ['json'],
            type: 'json',
            value: '{"a":1}',
        });
        await expand(el);
        const options = opened(edit);
        expect(options).toMatchObject({
            value: '{\n    "a": 1\n}',
            stateId: 'typedInput/json',
            focus: true,
        });
        options.complete('{\n  "b": 2\n}');
        await el.updateComplete;
        expect(el.value).toBe('{"b":2}');
        options.complete('{ broken');
        await el.updateComplete;
        expect(el.value).toBe('{ broken');
    });

    it('opens JSON that does not parse as it is', async () => {
        const edit = stubEditor('editJSON');
        const el = await mount({ types: ['json'], type: 'json', value: '{' });
        await expand(el);
        expect(opened(edit).value).toBe('{');
    });

    it('edits JSONata with its tabs as new lines', async () => {
        const edit = stubEditor('editExpression');
        const el = await mount({
            types: ['jsonata'],
            type: 'jsonata',
            value: 'a\tb',
        });
        await expand(el);
        const options = opened(edit);
        expect(options).toMatchObject({
            value: 'a\nb',
            stateId: 'typedInput/jsonata',
        });
        options.complete('x\ny');
        await el.updateComplete;
        expect(el.value).toBe('x\ty');
    });

    it('edits a buffer', async () => {
        const edit = stubEditor('editBuffer');
        const el = await mount({ types: ['bin'], type: 'bin', value: '[1]' });
        await expand(el);
        const options = opened(edit);
        expect(options).toMatchObject({
            value: '[1]',
            stateId: 'typedInput/bin',
        });
        options.complete('[2]');
        await el.updateComplete;
        expect(el.value).toBe('[2]');
        expect(valueEvents()).toEqual([{ type: 'bin', value: '[2]' }]);
    });

    it.each(['json', 'jsonata', 'bin', 'node'])(
        'does nothing for %s outside Node-RED',
        async (type) => {
            const el = await mount({ types: [type], type, value: '1' });
            await expand(el);
            expect(el.value).toBe('1');
            expect(events).toEqual([]);
        },
    );

    it('picks a node from the workspace, hiding the tray meanwhile', async () => {
        const tray = { hide: vi.fn(), show: vi.fn() };
        const selectNodes = vi.fn();
        red().tray = tray;
        red().view = { selectNodes };
        const el = await mount({ types: ['node'], type: 'node', value: '' });
        await expand(el);
        expect(tray.hide).toHaveBeenCalledOnce();
        const options = selectNodes.mock.calls[0][0] as {
            single: boolean;
            selected: string[];
            onselect: (s: { id: string }) => void;
            oncancel: () => void;
        };
        expect(options).toMatchObject({ single: true, selected: [''] });

        options.oncancel();
        expect(tray.show).toHaveBeenCalledOnce();
        options.onselect({ id: 'n2' });
        await el.updateComplete;
        expect(el.value).toBe('n2');
        expect(tray.show).toHaveBeenCalledTimes(2);
    });
});

describe('node', () => {
    beforeAll(load);

    it("shows the node's label and colour from the editor", async () => {
        red().nodes = {
            node: (id: string) => ({ id, type: 'inject', name: 'Tick' }),
        };
        red().utils = {
            getNodeLabel: (n: { name: string }) => `label ${n.name}`,
            getNodeColor: () => 'rgb(1, 2, 3)',
        };
        const el = await mount({ types: ['node'], type: 'node', value: 'n1' });
        expect(shadow(el, '.node-name')!.textContent).toBe('label Tick');
        expect(shadow(el, '.node-swatch')!.style.backgroundColor).toBe(
            'rgb(1, 2, 3)',
        );
        expect(shadow(el, 'input#input')).toBeNull();
    });

    it('falls back to the name, then the id', async () => {
        const nodes: Record<
            string,
            { id: string; type: string; name?: string }
        > = {
            n1: { id: 'n1', type: 'inject', name: 'Tick' },
            n2: { id: 'n2', type: 'inject' },
        };
        red().nodes = { node: (id: string) => nodes[id] };
        const el = await mount({ types: ['node'], type: 'node', value: 'n1' });
        expect(shadow(el, '.node-name')!.textContent).toBe('Tick');
        el.value = 'n2';
        await el.updateComplete;
        expect(shadow(el, '.node-name')!.textContent).toBe('n2');
    });

    it('shows the id as text for a node that is not in the workspace', async () => {
        red().nodes = { node: () => null };
        const el = await mount({
            types: ['node'],
            type: 'node',
            value: 'gone',
        });
        expect(shadow(el, '.node-name')).toBeNull();
        expect(shadow<HTMLInputElement>(el, 'input#input')!.value).toBe('gone');
    });
});

describe('env', () => {
    beforeAll(load);

    it('completes environment variables, inside ${} too', async () => {
        red().utils = { getEnvVars: () => ['PATH', 'HOME', 'MY_HOME'] };
        const el = await mount({ types: ['env'], type: 'env', value: '' });
        const values = async (q: string) =>
            (await complete(el, q)).map((c) => c.value);
        expect(await values('home')).toEqual(['HOME', 'MY_HOME']);
        // eslint-disable-next-line no-template-curly-in-string
        expect(await values('${ho')).toEqual(['${HOME}', '${MY_HOME}']);
        // eslint-disable-next-line no-template-curly-in-string
        expect(await values('${PATH}')).toEqual(['${PATH}']);
    });

    it('completes nothing outside Node-RED', async () => {
        const el = await mount({ types: ['env'], type: 'env', value: '' });
        expect(await complete(el, '')).toEqual([]);
    });
});

describe('conf-types', () => {
    beforeAll(load);

    it('offers the config node types, without global-config', async () => {
        const defs = [
            { type: 'server', set: { id: 'ha/server', module: 'ha' } },
            {
                type: 'mqtt-broker',
                set: { id: 'node-red/mqtt', module: 'node-red' },
            },
            {
                type: 'global-config',
                set: { id: 'node-red/global', module: '' },
            },
        ];
        const getNodeDefinitions = vi.fn(
            ({ filter }: { filter: (d: (typeof defs)[0]) => boolean }) =>
                defs.filter(filter),
        );
        red().nodes = { registry: { getNodeDefinitions } };
        const el = await mount({
            types: ['conf-types'],
            type: 'conf-types',
            value: 'server',
        });
        expect(getNodeDefinitions).toHaveBeenCalledWith(
            expect.objectContaining({ configOnly: true }),
        );
        expect(optionItems(el).items.map((i) => i.value)).toEqual([
            'server',
            'mqtt-broker',
        ]);
        expect(optionItems(el).value).toBe('server');
    });

    it('has no options outside Node-RED', async () => {
        const el = await mount({
            types: ['conf-types'],
            type: 'conf-types',
            value: '',
        });
        expect(shadow(el, 'ha-ws-select.option-select')).toBeNull();
    });
});

describe('custom types', () => {
    beforeAll(load);

    it('draws the value with valueLabel', async () => {
        const el = await mount({
            types: [
                {
                    value: 'vl',
                    label: 'VL',
                    valueLabel: (c: HTMLElement, v: string) => {
                        c.textContent = `<${v}>`;
                    },
                },
            ],
            type: 'vl',
            value: 'x',
        });
        expect(shadow(el, '#value-label')!.textContent).toBe('<x>');
        expect(shadow(el, 'input#input')).toBeNull();
    });

    it('completes from a factory, naming an element label by its value', async () => {
        const el = await mount({
            types: [
                {
                    value: 'f',
                    label: 'F',
                    autoComplete: () => (v: string) => [
                        { value: `${v}1`, label: `${v} one` },
                        {
                            value: `${v}2`,
                            label: document.createElement('b'),
                        },
                    ],
                },
            ],
            type: 'f',
            value: '',
        });
        expect(await complete(el, 'q')).toEqual([
            { value: 'q1', label: 'q one' },
            { value: 'q2', label: 'q2' },
        ]);
    });
});

describe('the built-in none type', () => {
    beforeAll(async () => {
        installRedTranslate();
        await load();
    });

    afterEach(() => {
        document.body.innerHTML = '';
    });

    it('is named, takes no value and keeps the stored one', async () => {
        const el = await mount({
            types: ['msg', 'none'],
            type: 'none',
            value: 'kept',
        });

        expect(typeItems(el).map((item) => item.label)).toEqual([
            'msg.',
            'none',
        ]);
        expect(shadow(el, 'input')).toBeNull();
        expect(el.value).toBe('kept');
    });
});

describe('reset-type', () => {
    afterEach(() => {
        document.body.replaceChildren();
        events.length = 0;
    });

    beforeAll(load);

    async function change(
        props: Partial<NRTypedInput>,
        types: string[],
    ): Promise<NRTypedInput> {
        const el = await mount(props);
        el.types = types;
        await el.updateComplete;
        return el;
    }

    const props = { types: ['str', 'num'], type: 'str', value: 'kept' };

    it('takes the first type when new types drop the current one', async () => {
        const el = await change({ ...props, resetType: true }, ['num', 'msg']);

        expect(el.type).toBe('num');
        expect(el.value).toBe('kept');
        expect(events).toEqual([]);
    });

    it('takes the first of new types given as definitions', async () => {
        const el = await change({ ...props, resetType: true }, [
            { value: 'num', label: 'Number' },
            'msg',
        ] as string[]);

        expect(el.type).toBe('num');
    });

    it('keeps a type the new types still offer', async () => {
        const el = await change({ ...props, resetType: true }, ['num', 'str']);

        expect(el.type).toBe('str');
    });

    it('keeps a stored type that was not on offer', async () => {
        const el = await change({ ...props, type: 'bool', resetType: true }, [
            'num',
        ]);

        expect(el.type).toBe('bool');
    });

    it('keeps the type through its first types', async () => {
        const el = create({ type: 'str', resetType: true });
        el.types = ['num'];
        document.body.append(el);
        await el.updateComplete;

        expect(el.type).toBe('str');
    });

    it('is off without the attribute', async () => {
        const el = await change(props, ['num']);

        expect(el.type).toBe('str');
    });

    it('is read from the attribute', async () => {
        document.body.innerHTML =
            '<ha-ws-typed-input reset-type type="str" types="[]"></ha-ws-typed-input>';
        const el = document.querySelector<NRTypedInput>('ha-ws-typed-input')!;
        await el.updateComplete;
        el.types = ['str'];
        await el.updateComplete;
        expect(el.type).toBe('str');

        el.types = ['num'];
        await el.updateComplete;
        expect(el.type).toBe('num');
    });
});
