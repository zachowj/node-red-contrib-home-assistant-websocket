import './HaConditionsNodeEditor.js';

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import type {
    HaConditionsNodeEditor,
    OutputValue,
} from './HaConditionsNodeEditor.js';

async function mount(): Promise<HaConditionsNodeEditor> {
    const el = document.createElement(
        'ha-ws-conditions-node-editor',
    ) as HaConditionsNodeEditor;
    document.body.append(el);
    await el.updateComplete;
    return el;
}

function panels(el: HaConditionsNodeEditor): HTMLElement[] {
    return [...el.shadowRoot!.querySelectorAll<HTMLElement>('.output')];
}

const detailsOf = (el: HaConditionsNodeEditor, index: number) =>
    panels(el)[index].querySelector('details')!;

function titles(el: HaConditionsNodeEditor): string[] {
    return panels(el).map((p) =>
        p.querySelector('.panel-title')!.textContent!.trim(),
    );
}

async function clickAdd(el: HaConditionsNodeEditor): Promise<void> {
    el.shadowRoot!.querySelector<HTMLButtonElement>('button.add')!.click();
    await el.updateComplete;
}

async function clickRemove(
    el: HaConditionsNodeEditor,
    index: number,
): Promise<void> {
    const button = [...panels(el)[index].querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === 'Remove',
    )!;
    button.click();
    await el.updateComplete;
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('ha-ws-conditions-node-editor', () => {
    it('renders one filled output panel and an add button by default', async () => {
        const el = await mount();

        expect(panels(el)).toHaveLength(1);
        expect(detailsOf(el, 0).open).toBe(true);
        expect(titles(el)).toEqual(['Output 1']);

        const add = el.shadowRoot!.querySelector('button.add')!;
        expect(add.textContent!.trim()).toBe('+ Add Output');
    });

    it('adds outputs and numbers them in order', async () => {
        const el = await mount();

        await clickAdd(el);
        expect(titles(el)).toEqual(['Output 1', 'Output 2']);

        await clickAdd(el);
        expect(titles(el)).toEqual(['Output 1', 'Output 2', 'Output 3']);
    });

    it('removes outputs and renumbers the rest', async () => {
        const el = await mount();
        await clickAdd(el);
        await clickAdd(el);

        await clickRemove(el, 0);
        expect(titles(el)).toEqual(['Output 1', 'Output 2']);

        await clickRemove(el, 0);
        expect(titles(el)).toEqual(['Output 1']);
    });

    it('collapses a panel from its summary, not from its Remove button', async () => {
        const el = await mount();
        await clickAdd(el);
        const summary = detailsOf(el, 0).querySelector('summary')!;
        expect(summary.querySelector('button')).toBeNull();

        await userEvent.click(summary);
        expect(detailsOf(el, 0).open).toBe(false);
        summary.focus();
        await userEvent.keyboard('{Enter}');
        expect(detailsOf(el, 0).open).toBe(true);

        const remove = panels(el)[1].querySelector('button.remove')!;
        const describedBy = remove.getAttribute('aria-describedby')!;
        expect(
            el.shadowRoot!.getElementById(describedBy)!.textContent!.trim(),
        ).toBe('Output 2');
    });

    it('keeps each panel collapsed or open when another is removed', async () => {
        const el = await mount();
        await clickAdd(el);
        await clickAdd(el);
        detailsOf(el, 1).open = false;

        await clickRemove(el, 0);

        expect([detailsOf(el, 0).open, detailsOf(el, 1).open]).toEqual([
            false,
            true,
        ]);
    });

    // the node editor hands the emitted conditions back to the editor
    it.each([
        // deleting the only condition leaves the Add Condition button
        ['Duplicate', '{Enter}', '.condition-row .menu-button'],
        ['Delete', '{End}{Enter}', '[data-picker-anchor]'],
    ])(
        'keeps focus on a button after %s in a nested editor',
        async (_action, keys, target) => {
            const el = await mount();
            const leaf = {
                condition: 'context',
                property: 'a',
                propertyType: 'flow',
                operator: 'is',
                values: [{ value: 'x', valueType: 'str' }],
            };
            el.setValues([
                {
                    title: '',
                    outputMode: 'default',
                    conditions: { condition: 'and', conditions: [leaf] },
                },
            ]);
            await el.updateComplete;
            const editor = panels(el)[0].querySelector(
                'ha-ws-conditions-editor',
            )!;
            await editor.updateComplete;
            const buttons = () => [
                ...editor.shadowRoot!.querySelectorAll<HTMLElement>(
                    '.menu-button',
                ),
            ];

            buttons()[1].focus();
            await userEvent.keyboard('{Enter}');
            await userEvent.keyboard(keys);
            await new Promise((resolve) => setTimeout(resolve, 50));

            expect(editor.shadowRoot!.activeElement).toBe(
                editor.shadowRoot!.querySelector(target),
            );
        },
    );

    describe('emitted outputs', () => {
        const emitted = (el: HaConditionsNodeEditor) => {
            const events: OutputValue[][] = [];
            el.addEventListener('outputs-changed', (e) =>
                events.push(
                    (e as CustomEvent<{ outputs: OutputValue[] }>).detail
                        .outputs,
                ),
            );
            return events;
        };
        const modeSelect = (el: HaConditionsNodeEditor, index: number) =>
            panels(el)[index].querySelector<HTMLSelectElement>(
                'select.output-mode',
            )!;
        const setMode = async (
            el: HaConditionsNodeEditor,
            index: number,
            mode: string,
        ) => {
            const select = modeSelect(el, index);
            select.value = mode;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            await el.updateComplete;
        };

        it('emits the outputs when one is added and removed', async () => {
            const el = await mount();
            const events = emitted(el);

            await clickAdd(el);
            expect(events).toHaveLength(1);
            expect(events[0].map((o) => o.title)).toEqual([
                'Output 1',
                'Output 2',
            ]);

            await clickRemove(el, 0);
            expect(events).toHaveLength(2);
            expect(events[1].map((o) => o.title)).toEqual(['Output 1']);
        });

        it('renumbers after removing a middle output, keeping the others', async () => {
            const el = await mount();
            await clickAdd(el);
            await clickAdd(el);
            const ids = el.outputs.map((o) => o.id);
            const events = emitted(el);

            await clickRemove(el, 1);

            expect(titles(el)).toEqual(['Output 1', 'Output 2']);
            expect(el.outputs.map((o) => o.id)).toEqual([ids[0], ids[2]]);
            expect(events.at(-1)!.map((o) => o.title)).toEqual([
                'Output 1',
                'Output 2',
            ]);
        });

        it('adds a given output and numbers it last', async () => {
            const el = await mount();
            el.addOutput({
                id: 'given',
                title: 'ignored',
                outputMode: 'default',
                conditions: { condition: 'or', conditions: [] },
            });
            await el.updateComplete;

            expect(titles(el)).toEqual(['Output 1', 'Output 2']);
            expect(el.getValues()[1].conditions).toEqual({
                condition: 'or',
                conditions: [],
            });
        });

        it('shows output properties only in custom mode', async () => {
            const el = await mount();
            const events = emitted(el);
            expect(panels(el)[0].querySelector('ha-ws-output-properties')).toBe(
                null,
            );

            await setMode(el, 0, 'custom');
            expect(
                panels(el)[0].querySelector('ha-ws-output-properties'),
            ).not.toBeNull();
            expect(events.at(-1)![0]).toMatchObject({
                outputMode: 'custom',
                outputProperties: [],
            });

            await setMode(el, 0, 'default');
            expect(panels(el)[0].querySelector('ha-ws-output-properties')).toBe(
                null,
            );
            expect(events.at(-1)![0].outputMode).toBe('default');
            expect(el.getValues()[0]).not.toHaveProperty('outputProperties');
        });

        it('keeps edited properties when switching back to custom after a reload', async () => {
            const el = await mount();
            const props = [
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: 'x',
                    valueType: 'str',
                },
            ];
            el.setValues([
                {
                    title: '',
                    outputMode: 'custom',
                    outputProperties: props,
                    conditions: { condition: 'and', conditions: [] },
                },
            ]);
            await el.updateComplete;

            expect(el.getValues()[0].outputProperties).toEqual(props);
        });

        it('emits edited output properties without leaking the list change', async () => {
            const el = await mount();
            await setMode(el, 0, 'custom');
            const events = emitted(el);
            let leaked = 0;
            el.addEventListener('change', () => leaked++);
            const value = [
                {
                    property: 'topic',
                    propertyType: 'msg',
                    value: 'a',
                    valueType: 'str',
                },
            ];

            panels(el)[0]
                .querySelector('ha-ws-output-properties')!
                .dispatchEvent(
                    new CustomEvent('change', {
                        detail: { value },
                        bubbles: true,
                        composed: true,
                    }),
                );
            await el.updateComplete;

            expect(leaked).toBe(0);
            expect(events).toHaveLength(1);
            expect(events[0][0].outputProperties).toEqual(value);
            expect(el.getValues()[0].outputProperties).toEqual(value);
        });

        it('connectedCallback keeps preset outputs instead of adding a default', async () => {
            const el = document.createElement(
                'ha-ws-conditions-node-editor',
            ) as HaConditionsNodeEditor;
            el.setValues([
                {
                    title: '',
                    outputMode: 'default',
                    conditions: { condition: 'and', conditions: [] },
                },
                {
                    title: '',
                    outputMode: 'default',
                    conditions: { condition: 'or', conditions: [] },
                },
            ]);
            document.body.append(el);
            await el.updateComplete;

            expect(titles(el)).toEqual(['Output 1', 'Output 2']);
        });

        it('setting value from a JSON string or ignoring invalid JSON', async () => {
            const el = await mount();
            el.value = JSON.stringify([
                {
                    title: '',
                    outputMode: 'default',
                    conditions: { condition: 'or', conditions: [] },
                },
                {
                    title: '',
                    outputMode: 'default',
                    conditions: { condition: 'or', conditions: [] },
                },
            ]);
            await el.updateComplete;
            expect(titles(el)).toHaveLength(2);

            el.value = '{not json';
            await el.updateComplete;
            expect(titles(el)).toHaveLength(2);
        });
    });

    it('getValues returns the default output without internal ids', async () => {
        const el = await mount();

        const values = el.getValues();
        expect(values).toHaveLength(1);
        expect(values[0]).toMatchObject({
            title: 'Output 1',
            outputMode: 'default',
        });
        expect(values[0].conditions).not.toHaveProperty('id');
    });

    it('setValues replaces the outputs and renumbers their titles', async () => {
        const el = await mount();
        const values: OutputValue[] = [
            {
                title: 'A',
                outputMode: 'default',
                conditions: { condition: 'and', conditions: [] },
            },
            {
                title: 'B',
                outputMode: 'default',
                conditions: { condition: 'or', conditions: [] },
            },
        ];

        el.setValues(values);
        await el.updateComplete;

        expect(panels(el)).toHaveLength(2);
        const after = el.getValues();
        expect(after.map((v) => v.title)).toEqual(['Output 1', 'Output 2']);
        expect(after.map((v) => v.conditions)).toEqual([
            { condition: 'and', conditions: [] },
            { condition: 'or', conditions: [] },
        ]);
    });
});
