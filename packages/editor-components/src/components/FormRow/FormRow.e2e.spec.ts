import './NRTextField.js';
import './NRCheckbox.js';
import './NRCompoundField.js';
import './NRSelectField.js';

import { html } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';
import { cdp, page, server, userEvent } from 'vitest/browser';

import { defineElement } from '../../utils/define-element.js';
import { FormRow } from './FormRow.js';
import type { NRCheckbox } from './NRCheckbox.js';
import type { NRCompoundField } from './NRCompoundField.js';
import type { NRSelectField } from './NRSelectField.js';
import type { NRTextField } from './NRTextField.js';

/** A picker stand-in: the row shell around a button, as HA selectors use it. */
class TestPicker extends FormRow {
    opened = 0;

    protected renderControl() {
        return html`<button
            id="control"
            type="button"
            aria-labelledby="label"
            aria-describedby=${this.describedBy}
            @click=${() => this.opened++}
        >
            Pick
        </button>`;
    }
}
defineElement('ha-ws-test-picker', TestPicker);

async function mount<T extends FormRow>(
    tag: string,
    props: Partial<T> = {},
    children = '',
): Promise<T> {
    const el = document.createElement(tag) as T;
    Object.assign(el, props);
    el.innerHTML = children;
    document.body.append(el);
    await el.updateComplete;
    return el;
}

const $ = <T extends Element = HTMLElement>(el: Element, selector: string) =>
    el.shadowRoot!.querySelector<T>(selector)!;

/** The focused element, looking through shadow roots. */
function deepActive(): Element | null {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) {
        active = active.shadowRoot.activeElement;
    }
    return active;
}

const click = (el: Element) => userEvent.click(page.elementLocator(el));

interface AxNode {
    role: string;
    name: string;
    description: string;
    invalid: boolean;
    required: boolean;
}

// Only Chromium exposes its accessibility tree (over CDP)
const chromiumOnly = { skip: server.browser !== 'chromium' };

/** Chromium's own accessibility tree for the test frame. */
async function axTree(): Promise<AxNode[]> {
    const session = cdp() as unknown as {
        send(method: string, params?: object): Promise<any>;
    };
    const { frameTree } = await session.send('Page.getFrameTree');
    const frames: any[] = [frameTree];
    const nodes: AxNode[] = [];
    while (frames.length) {
        const { frame, childFrames } = frames.shift();
        frames.push(...(childFrames ?? []));
        const tree = await session.send('Accessibility.getFullAXTree', {
            frameId: frame.id,
        });
        for (const node of tree.nodes) {
            if (node.ignored) continue;
            const property = (name: string) =>
                node.properties?.find((p: any) => p.name === name)?.value.value;
            nodes.push({
                role: node.role?.value,
                name: node.name?.value ?? '',
                description: node.description?.value ?? '',
                invalid: ![undefined, false, 'false'].includes(
                    property('invalid'),
                ),
                required: !!property('required'),
            });
        }
    }
    return nodes;
}

async function axNode(role: string, name: string): Promise<AxNode> {
    const tree = await axTree();
    const found = tree.find((n) => n.role === role && n.name === name);
    if (!found) {
        const same = tree.filter((n) => n.role === role).map((n) => n.name);
        throw new Error(
            `no ${role} named "${name}"; ${role}s: ${JSON.stringify(same)}`,
        );
    }
    return found;
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('ha-ws-text-field', () => {
    it(
        'takes its accessible name from the visible label',
        chromiumOnly,
        async () => {
            await mount<NRTextField>('ha-ws-text-field', { label: 'Topic' });

            expect(await axNode('textbox', 'Topic')).toMatchObject({
                description: '',
                invalid: false,
                required: false,
            });
        },
    );

    it('is described by the error, then the helper', chromiumOnly, async () => {
        await mount<NRTextField>('ha-ws-text-field', {
            label: 'Topic',
            helper: 'Sent as msg.topic.',
            error: 'Topic is required.',
            required: true,
        });

        expect(await axNode('textbox', 'Topic')).toMatchObject({
            description: 'Topic is required. Sent as msg.topic.',
            invalid: true,
            required: true,
        });
    });

    it('shows an error only when `error` is set', async () => {
        const el = await mount<NRTextField>('ha-ws-text-field', {
            label: 'Topic',
            required: true,
        });
        const input = $<HTMLInputElement>(el, 'input');

        await userEvent.type(page.elementLocator(input), 'a');
        await userEvent.keyboard('{Backspace}{Tab}');

        expect($(el, '.error')).toBeNull();
        expect(input.hasAttribute('aria-invalid')).toBe(false);
        expect(input.hasAttribute('aria-describedby')).toBe(false);
    });

    it("shows no required marker, as Node-RED's rows don't", async () => {
        const el = await mount<NRTextField>('ha-ws-text-field', {
            label: 'Topic',
            required: true,
        });

        expect($(el, 'label').textContent?.trim()).toBe('Topic');
        expect($(el, 'input').getAttribute('aria-required')).toBe('true');
    });

    it('focuses the input when the label is clicked', async () => {
        const el = await mount<NRTextField>('ha-ws-text-field', {
            label: 'Topic',
        });

        await click($(el, 'label'));

        expect(deepActive()).toBe($(el, 'input'));
    });

    it('fires value-changed only for user input', async () => {
        const values: string[] = [];
        document.body.addEventListener('value-changed', (e) =>
            values.push((e as CustomEvent).detail.value),
        );
        const el = await mount<NRTextField>('ha-ws-text-field', {
            label: 'Topic',
            value: 'a',
        });
        el.value = 'b';
        await el.updateComplete;
        const input = $<HTMLInputElement>(el, 'input');
        expect(input.value).toBe('b');
        expect(values).toEqual([]);

        await userEvent.type(page.elementLocator(input), 'c');

        expect(el.value).toBe('bc');
        expect(values).toEqual(['bc']);
    });

    it('shows a value the node trims while the user types', async () => {
        const el = await mount<NRTextField>('ha-ws-text-field', {
            label: 'Topic',
        });
        el.addEventListener('input', () => {
            el.value = String(el.value).trim();
        });
        const input = $<HTMLInputElement>(el, 'input');

        await userEvent.type(page.elementLocator(input), 'a ');
        await el.updateComplete;

        expect(input.value).toBe('a');
    });
});

describe('ha-ws-checkbox', () => {
    it(
        'is a named checkbox with its description and state',
        chromiumOnly,
        async () => {
            const el = await mount<NRCheckbox>('ha-ws-checkbox', {
                label: 'Output initially',
                helper: 'Also on deploy.',
                error: 'Pick one.',
                required: true,
            });

            expect(await axNode('checkbox', 'Output initially')).toMatchObject({
                description: 'Pick one. Also on deploy.',
                invalid: true,
            });
            // Chromium leaves `aria-required` on a native checkbox out of its tree
            expect($(el, 'input').getAttribute('aria-required')).toBe('true');
        },
    );

    it('focuses and toggles when the label is clicked', async () => {
        const changes: boolean[] = [];
        const el = await mount<NRCheckbox>('ha-ws-checkbox', {
            label: 'Output initially',
        });
        el.addEventListener('value-changed', (e) =>
            changes.push((e as CustomEvent).detail.value),
        );

        await click($(el, 'label'));

        expect(deepActive()).toBe($(el, 'input'));
        expect(el.checked).toBe(true);
        expect(changes).toEqual([true]);
    });

    const box = (el: Element) => el.getBoundingClientRect();

    it('draws a switch at the right edge of its row', async () => {
        const el = await mount<NRCheckbox>('ha-ws-checkbox', {
            label: 'Output initially',
        });
        el.style.width = '400px';

        const input = box($(el, 'input'));

        expect(input.width).toBeGreaterThan(input.height * 1.5);
        expect(input.right).toBeCloseTo(box(el).right, 0);
    });

    it('wraps a long label and keeps the switch visible', async () => {
        const el = await mount<NRCheckbox>('ha-ws-checkbox', {
            label: 'Ignore the state change when the previous state is unavailable',
        });
        el.style.width = '180px';

        const label = box($(el, 'label'));
        const input = box($(el, 'input'));

        expect(label.height).toBeGreaterThan(30);
        expect(input.width).toBeGreaterThan(30);
        expect(input.left).toBeGreaterThanOrEqual(label.right);
        expect(input.right).toBeLessThanOrEqual(box(el).right);
    });

    it('toggles with the space bar', async () => {
        const el = await mount<NRCheckbox>('ha-ws-checkbox', {
            label: 'Output initially',
        });

        await userEvent.tab();
        await userEvent.keyboard(' ');

        expect(deepActive()).toBe($(el, 'input'));
        expect(el.checked).toBe(true);
    });

    it('shows that it is disabled, and ignores a click', async () => {
        const el = await mount<NRCheckbox>('ha-ws-checkbox', {
            label: 'Output initially',
            disabled: true,
        });
        const input = $<HTMLInputElement>(el, 'input');

        // Playwright waits for a disabled control's label to be enabled
        $(el, 'label').click();

        expect(el.checked).toBe(false);
        expect(input.disabled).toBe(true);
        expect(Number(getComputedStyle(input).opacity)).toBeLessThan(1);
    });

    it.each(['error', 'input-error'])(
        'marks the switch when invalid (%s)',
        async (how) => {
            const el = await mount<NRCheckbox>('ha-ws-checkbox', {
                label: 'Output initially',
                error: how === 'error' ? 'Pick one.' : '',
            });
            if (how === 'input-error') el.classList.add(how);

            expect(getComputedStyle($(el, 'input')).boxShadow).toContain(
                'rgb(214, 97, 95)',
            );
        },
    );

    it('rings the switch on keyboard focus', async () => {
        const el = await mount<NRCheckbox>('ha-ws-checkbox', {
            label: 'Output initially',
        });

        await userEvent.tab();

        expect(getComputedStyle($(el, 'input')).outlineStyle).toBe('solid');
    });
});

describe('ha-ws-select-field', () => {
    const OPTIONS = '<option value="get">Get</option>';

    it(
        'names its button from the label, described by error and helper',
        chromiumOnly,
        async () => {
            await mount<NRSelectField>(
                'ha-ws-select-field',
                {
                    label: 'Mode',
                    value: 'get',
                    helper: 'What the node does.',
                    error: 'Pick one.',
                },
                OPTIONS,
            );

            expect(await axNode('button', 'Mode: Get')).toMatchObject({
                description: 'Pick one. What the node does.',
                invalid: true,
            });
        },
    );

    it('focuses the button when the label is clicked', async () => {
        const el = await mount<NRSelectField>(
            'ha-ws-select-field',
            { label: 'Mode' },
            OPTIONS,
        );

        await click($(el, 'label'));

        const select = $(el, 'ha-ws-select');
        expect(deepActive()).toBe($(select, 'button'));
    });
});

describe('ha-ws-compound-field', () => {
    const CONTROLS = `
        <input aria-label="Duration" />
        <select aria-label="Units"><option>seconds</option></select>
    `;

    it(
        'is a group named by the row label, with named controls',
        chromiumOnly,
        async () => {
            await mount<NRCompoundField>(
                'ha-ws-compound-field',
                {
                    label: 'For',
                    helper: 'Wait this long.',
                    error: 'Not a number.',
                    required: true,
                },
                CONTROLS,
            );

            expect(await axNode('group', 'For')).toMatchObject({
                description: 'Not a number. Wait this long.',
            });
            expect(await axNode('textbox', 'Duration')).toMatchObject({
                invalid: true,
                required: true,
            });
            expect(await axNode('combobox', 'Units')).toMatchObject({
                invalid: true,
            });
            // Chromium leaves `aria-required` on a native select out of its tree
            expect(
                document.querySelector('select')!.getAttribute('aria-required'),
            ).toBe('true');
        },
    );

    it('clears the invalid and required states again', async () => {
        const el = await mount<NRCompoundField>(
            'ha-ws-compound-field',
            { label: 'For', error: 'Not a number.', required: true },
            CONTROLS,
        );

        el.error = '';
        el.required = false;
        await el.updateComplete;

        const input = el.querySelector('input')!;
        expect(input.hasAttribute('aria-invalid')).toBe(false);
        expect(input.hasAttribute('aria-required')).toBe(false);
    });

    it('leaves a state it did not set on a control', async () => {
        const el = await mount<NRCompoundField>(
            'ha-ws-compound-field',
            { label: 'For' },
            '<input aria-label="Duration" aria-required="true" aria-invalid="true" />',
        );
        const input = el.querySelector('input')!;

        el.helper = 'Wait this long.';
        await el.updateComplete;
        el.error = 'Not a number.';
        await el.updateComplete;
        el.error = '';
        await el.updateComplete;

        expect(input.getAttribute('aria-required')).toBe('true');
        expect(input.getAttribute('aria-invalid')).toBe('true');
    });

    it('gives native controls the lib look without page CSS', async () => {
        const el = await mount<NRCompoundField>(
            'ha-ws-compound-field',
            { label: 'For' },
            CONTROLS,
        );

        for (const control of el.querySelectorAll<HTMLElement>(
            'input, select',
        )) {
            expect(control.getBoundingClientRect().height).toBe(34);
        }
    });

    it('marks a control added later', async () => {
        const el = await mount<NRCompoundField>('ha-ws-compound-field', {
            label: 'For',
            error: 'Not a number.',
        });

        const input = document.createElement('input');
        el.append(input);

        await expect
            .poll(() => input.getAttribute('aria-invalid'))
            .toBe('true');
    });

    it('focuses its first control when the label is clicked', async () => {
        const el = await mount<NRCompoundField>(
            'ha-ws-compound-field',
            { label: 'For' },
            CONTROLS,
        );

        await click($(el, 'label'));

        expect(document.activeElement).toBe(el.querySelector('input'));
    });

    it('focuses into a first control that is itself a component', async () => {
        const el = await mount<NRCompoundField>(
            'ha-ws-compound-field',
            { label: 'For' },
            '<ha-ws-text-field label="Duration"></ha-ws-text-field>',
        );
        const inner = el.querySelector<NRTextField>('ha-ws-text-field')!;
        await inner.updateComplete;

        await click($(el, 'label'));

        expect(deepActive()).toBe($(inner, 'input'));
    });
});

describe('row shell', () => {
    it('names a picker button from the label', chromiumOnly, async () => {
        await mount<TestPicker>('ha-ws-test-picker', {
            label: 'Entity',
            helper: 'Which entity.',
        });

        expect(await axNode('button', 'Entity')).toMatchObject({
            description: 'Which entity.',
        });
    });

    it('focuses the picker on label click without opening it', async () => {
        const el = await mount<TestPicker>('ha-ws-test-picker', {
            label: 'Entity',
        });

        await click($(el, 'label'));

        expect(deepActive()).toBe($(el, 'button'));
        expect(el.opened).toBe(0);
    });

    it('lays out a 100px label column, and a control that fills the rest', async () => {
        const el = await mount<NRTextField>('ha-ws-text-field', {
            label: 'A very long translated label Zustandsänderungsbenachrichtigung',
        });
        el.style.width = '600px';

        const label = $(el, 'label').getBoundingClientRect();
        const input = $(el, 'input').getBoundingClientRect();
        expect(label.width).toBe(100);
        expect(label.height).toBeGreaterThan(input.height);
        expect($(el, 'label').scrollWidth).toBeLessThanOrEqual(100);
        // the row, less the label and the gap
        expect(input.width).toBeCloseTo(600 - 100 - 4, 0);
        expect(input.height).toBe(34);
        expect(getComputedStyle(el).marginBottom).toBe('12px');
    });

    it('takes its focus and error border colours from Node-RED tokens', async () => {
        document.documentElement.style.cssText = `
            --red-ui-form-input-focus-color: rgb(1, 2, 3);
            --red-ui-form-input-border-error-color: rgb(4, 5, 6);
        `;
        const el = await mount<NRTextField>('ha-ws-text-field', {
            label: 'Topic',
        });
        const input = $<HTMLInputElement>(el, 'input');

        input.focus();
        expect(getComputedStyle(input).borderTopColor).toBe('rgb(1, 2, 3)');

        el.error = 'Nope.';
        await el.updateComplete;
        expect(getComputedStyle(input).borderTopColor).toBe('rgb(4, 5, 6)');
        document.documentElement.style.cssText = '';
    });
});

describe('ha-ws-compound-field with a marked control', () => {
    it('marks only that control required and invalid', async () => {
        const el = await mount<NRCompoundField>(
            'ha-ws-compound-field',
            { required: true },
            '<input aria-label="Offset" /><select aria-label="Units"></select>',
        );
        const [input, select] = Array.from(el.children);
        el.markedControl = input;
        el.error = 'Required';
        await el.updateComplete;

        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(input.getAttribute('aria-required')).toBe('true');
        expect(select.hasAttribute('aria-invalid')).toBe(false);
        expect(select.hasAttribute('aria-required')).toBe(false);
    });
});

describe('bare rows', () => {
    it('take no label column and keep their name', async () => {
        const el = await mount<FormRow>('ha-ws-test-picker', {
            label: 'Entity',
        });
        el.setAttribute('bare', '');

        const control = $(el, '#control').getBoundingClientRect();
        expect(control.left).toBe(el.getBoundingClientRect().left);
        expect(getComputedStyle(el).marginBottom).toBe('0px');
        await expect
            .element(page.getByRole('button', { name: 'Entity' }))
            .toBeInTheDocument();
    });
});
