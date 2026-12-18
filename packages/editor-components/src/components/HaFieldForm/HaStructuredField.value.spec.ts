// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { installRedTranslate } from '../../test-helpers/red-i18n.js';
import type { HaStructuredField } from './HaStructuredField.js';

beforeAll(async () => {
    installRedTranslate();
    await import('./HaStructuredField.js');
});
afterEach(() => {
    document.body.innerHTML = '';
});

async function mount(value?: unknown) {
    const el = document.createElement(
        'ha-ws-structured-field',
    ) as HaStructuredField;
    const events: unknown[] = [];
    el.addEventListener('value-changed', (e) =>
        events.push((e as CustomEvent).detail.value),
    );
    if (value !== undefined) el.value = value;
    document.body.append(el);
    await el.updateComplete;
    const input = () =>
        el
            .shadowRoot!.querySelector('ha-ws-typed-input')!
            .shadowRoot!.querySelector('input')!;
    const type = async (text: string) => {
        input().value = text;
        input().dispatchEvent(new Event('input'));
        await el.updateComplete;
    };
    return { el, events, input, type };
}

describe('ha-ws-structured-field value contract', () => {
    it('lets only its own value-changed out, with no event on init', async () => {
        const { el, input } = await mount({ a: 1 });
        const seen: unknown[] = [];
        document.body.addEventListener('value-changed', (e) =>
            seen.push((e as CustomEvent).detail),
        );
        input().value = '{"a": 2}';
        input().dispatchEvent(new Event('input'));
        await el.updateComplete;
        expect(seen).toEqual([{ value: { a: 2 } }]);
    });

    it('does not mark an empty box invalid', async () => {
        const { input, type } = await mount({ a: 1 });
        await type('');
        expect(input().hasAttribute('aria-invalid')).toBe(false);
    });

    it('is an empty object until set', async () => {
        const { el, events } = await mount();
        expect(el.value).toEqual({});
        expect(events).toEqual([]);
    });

    it('shows a stored object as JSON and fires nothing', async () => {
        const { input, events } = await mount({ a: [1, 2], b: 'x' });
        expect(input().value).toBe('{"a":[1,2],"b":"x"}');
        expect(events).toEqual([]);
    });

    it('fires nothing when the node editor sets the value', async () => {
        const { el, events, input } = await mount({ a: 1 });
        el.value = { b: 2 };
        await el.updateComplete;
        expect(events).toEqual([]);
        expect(input().value).toBe('{"b":2}');
    });

    it('fires the parsed value on user input', async () => {
        const { events, type } = await mount({});
        await type('{"a": 1}');
        await type('[1, 2]');
        expect(events).toEqual([{ a: 1 }, [1, 2]]);
    });

    it('does not rewrite what the user typed', async () => {
        const { input, type } = await mount({});
        await type('{"a":1}');
        expect(input().value).toBe('{"a":1}');
    });

    it('keeps text that does not parse as a string, and marks it', async () => {
        const { el, events, input, type } = await mount({});
        await type('{"a": ');
        expect(events).toEqual(['{"a": ']);
        expect(el.value).toBe('{"a": ');
        expect(input().getAttribute('aria-invalid')).toBe('true');
        await type('{"a": 1}');
        expect(events.at(-1)).toEqual({ a: 1 });
        expect(input().hasAttribute('aria-invalid')).toBe(false);
    });

    it('shows a stored string that is not a structure as it is, marked', async () => {
        const { input, events } = await mount('{"a": ');
        expect(input().value).toBe('{"a": ');
        expect(input().getAttribute('aria-invalid')).toBe('true');
        expect(events).toEqual([]);
    });

    it('shows a stored scalar or null without marking it', async () => {
        for (const stored of [5, true, null]) {
            const { input, events } = await mount(stored);
            expect(input().hasAttribute('aria-invalid')).toBe(false);
            expect(events).toEqual([]);
            document.body.innerHTML = '';
        }
    });

    it('fires undefined, not {}, when the box is cleared', async () => {
        const { events, type } = await mount({ a: 1 });
        await type('');
        expect(events).toEqual([undefined]);
    });

    describe('allow-string', () => {
        async function mountStr(value?: unknown) {
            const m = await mount(value);
            m.el.allowString = true;
            await m.el.updateComplete;
            const typed = () =>
                m.el.shadowRoot!.querySelector('ha-ws-typed-input') as any;
            const pick = async (type: string) => {
                typed().type = type;
                typed().dispatchEvent(
                    new CustomEvent('value-changed', {
                        detail: { type, value: typed().value },
                    }),
                );
                await m.el.updateComplete;
            };
            return { ...m, typed, pick };
        }

        it('offers str and json, and starts a string on str', async () => {
            const { typed } = await mountStr('Play');
            expect(typed().type).toBe('str');
            expect(typed().types).toEqual(['str', 'json']);
        });

        it('starts an object on json', async () => {
            const { typed } = await mountStr({ a: 1 });
            expect(typed().type).toBe('json');
        });

        it('keeps plain text as a string, even when it looks like JSON', async () => {
            const { el, events, type, pick } = await mountStr('');
            await type('123');
            expect(el.value).toBe('123');
            expect(events.at(-1)).toBe('123');
            await pick('str');
            expect(el.value).toBe('123');
        });

        it('quotes the string when switching to json', async () => {
            const { el, input, pick } = await mountStr('Play');
            await pick('json');
            expect(el.value).toBe('Play');
            expect(input().value).toBe('"Play"');
            expect(input().hasAttribute('aria-invalid')).toBe(false);
        });

        it('unquotes a JSON string when switching to str', async () => {
            const { el, pick, type } = await mountStr({});
            await type('"Play"');
            await pick('str');
            expect(el.value).toBe('Play');
        });

        it('always quotes a string that looks like JSON when switching to json', async () => {
            for (const text of ['123', 'true', '{"a":1}']) {
                const { el, input, pick, type } = await mountStr('');
                await type(text);
                await pick('json');
                expect(el.value).toBe(text);
                expect(input().value).toBe(JSON.stringify(text));
                document.body.innerHTML = '';
            }
        });

        it('fires undefined for cleared str text', async () => {
            const { events, type } = await mountStr('Play');
            await type('');
            expect(events.at(-1)).toBeUndefined();
        });

        it('switches an empty json box to str with no value', async () => {
            const { el, pick, type } = await mountStr({});
            await type('');
            await pick('str');
            expect(el.value).toBeUndefined();
        });

        it('follows the type to a value the host sets', async () => {
            const { el, typed, pick } = await mountStr('Play');
            await pick('json');
            expect(typed().type).toBe('json');
            el.value = 'Pause';
            await el.updateComplete;
            expect(typed().type).toBe('str');
            await pick('str');
            el.value = { a: 1 };
            await el.updateComplete;
            expect(typed().type).toBe('json');
            expect(typed().value).toBe('{"a":1}');
        });

        it('keeps json mode for broken JSON the user typed', async () => {
            const { typed, type } = await mountStr({});
            await type('{"a": ');
            expect(typed().type).toBe('json');
        });

        it('does not offer str without allow-string', async () => {
            const { el } = await mount({});
            const typed = el.shadowRoot!.querySelector(
                'ha-ws-typed-input',
            ) as any;
            expect(typed.types).toEqual(['json']);
        });
    });
});
