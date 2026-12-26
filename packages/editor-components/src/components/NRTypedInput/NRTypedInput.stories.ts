import './NRTypedInput.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    host,
    pick,
    retype,
    selectButton,
    type SelectLike,
    shadow,
} from '../../test-helpers/play.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import type { NRTypedInput } from './NRTypedInput.js';

/** The nth <ha-ws-typed-input> in the story. */
function typedInput(canvasElement: HTMLElement, index = 0): NRTypedInput {
    return host<NRTypedInput>(canvasElement, 'ha-ws-typed-input', index);
}

/** The plain text <input> inside a typed input's shadow root. */
function textInput(el: NRTypedInput): HTMLInputElement {
    return shadow<HTMLInputElement>(el, 'input#input');
}

function errorTooltip(el: NRTypedInput): HTMLElement | null {
    return el.shadowRoot?.querySelector<HTMLElement>('.error-tooltip') ?? null;
}

/** The type picker (an ha-ws-select). */
function typeSelect(el: NRTypedInput): SelectLike {
    return shadow<SelectLike>(el, 'ha-ws-select.type-select');
}

// Inline SVG icons matching Node-RED style
const svgIconStr = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><text x="1" y="11" font-size="11" font-family="serif" font-style="italic" fill="#999">az</text></svg>`;
const svgIconNum = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><text x="1" y="11" font-size="11" font-family="sans-serif" font-weight="bold" fill="#999">#</text></svg>`;
const svgIconBool = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><circle cx="6.5" cy="6.5" r="4.5" fill="none" stroke="#999" stroke-width="1.3"/></svg>`;
const svgIconJson = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><text x="0" y="11" font-size="10" font-family="monospace" fill="#999">{}</text></svg>`;
const svgIconClock = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><circle cx="6.5" cy="6.5" r="5" fill="none" stroke="#999" stroke-width="1.2"/><line x1="6.5" y1="3.5" x2="6.5" y2="6.5" stroke="#999" stroke-width="1.2"/><line x1="6.5" y1="6.5" x2="9" y2="6.5" stroke="#999" stroke-width="1.2"/></svg>`;
const svgIconExpr = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><text x="0" y="11" font-size="10" font-family="monospace" fill="#999">f(x)</text></svg>`;
const svgIconMsg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><path fill="#999" d="M0 2v7h3v3l3-3h7V2H0zm11 5H5.2L3 9.2V7H2V4h9v3z"/></svg>`;
const svgIconFlow = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><circle cx="3.5" cy="6.5" r="2.5" fill="none" stroke="#999" stroke-width="1.2"/><circle cx="9.5" cy="6.5" r="2.5" fill="none" stroke="#999" stroke-width="1.2"/><line x1="6" y1="6.5" x2="7" y2="6.5" stroke="#999" stroke-width="1.2"/></svg>`;
const svgIconGlobal = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><circle cx="6.5" cy="6.5" r="5" fill="none" stroke="#999" stroke-width="1.2"/><ellipse cx="6.5" cy="6.5" rx="2.5" ry="5" fill="none" stroke="#999" stroke-width="1"/><line x1="1.5" y1="6.5" x2="11.5" y2="6.5" stroke="#999" stroke-width="0.8"/></svg>`;
const svgIconStar = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><polygon points="6.5,1 8.2,4.8 12.3,5.2 9.3,7.9 10.2,12 6.5,9.8 2.8,12 3.7,7.9 0.7,5.2 4.8,4.8" fill="#999"/></svg>`;
const svgIconInfo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 13"><circle cx="6.5" cy="6.5" r="5" fill="none" stroke="#999" stroke-width="1.2"/><line x1="6.5" y1="6" x2="6.5" y2="10" stroke="#999" stroke-width="1.3"/><circle cx="6.5" cy="4" r="0.8" fill="#999"/></svg>`;

const meta: Meta = {
    title: 'Node-RED/NRTypedInput',
    tags: ['autodocs'],
    render: (args: Record<string, unknown>) => html`
        <ha-ws-typed-input
            .types=${args.types}
            .type=${args.type}
            .value=${args.value}
            .placeholder=${args.placeholder ?? ''}
            .disabled=${args.disabled}
            @value-changed=${(e: CustomEvent) => {
                (
                    args.onValueChanged as
                        ((detail: unknown) => void) | undefined
                )?.(e.detail);
            }}
        ></ha-ws-typed-input>
    `,
    argTypes: {
        types: { control: 'object' },
        type: { control: 'text' },
        value: { control: 'text' },
        placeholder: { control: 'text' },
        disabled: { control: 'boolean' },
    },
};

export default meta;
type Story = StoryObj;

// ─── Playground ─────────────────────────────────────────────────────────────

/** Default playground with the most common built-in types. */
export const Default: Story = {
    args: {
        types: ['str', 'num', 'bool', 'json'],
        type: 'str',
        value: '',
        disabled: false,
        onValueChanged: fn(),
    },
    play: async ({ canvasElement, args, userEvent, step }) => {
        const el = typedInput(canvasElement);
        const onValueChanged = args.onValueChanged as ReturnType<typeof fn>;

        await step(
            'typing emits value-changed with the type and value',
            async () => {
                await userEvent.type(textInput(el), 'hello');
                await expect(onValueChanged).toHaveBeenLastCalledWith({
                    type: 'str',
                    value: 'hello',
                });
            },
        );

        await step('the type picker switches to num', async () => {
            await pick(userEvent, typeSelect(el), 'num');
            await waitFor(() => expect(el.type).toBe('num'));
            await expect(onValueChanged).toHaveBeenLastCalledWith(
                expect.objectContaining({ type: 'num' }),
            );
        });

        await step(
            'a non-numeric value shows an error, a number clears it',
            async () => {
                const input = textInput(el);
                await retype(userEvent, input, 'abc');
                await waitFor(() => expect(errorTooltip(el)).not.toBeNull());
                await expect(el.validate()).toBe(false);

                await retype(userEvent, input, '42');
                await waitFor(() => expect(errorTooltip(el)).toBeNull());
                await expect(el.getValue()).toBe('42');
            },
        );
    },
};

// ─── Unavailable type ───────────────────────────────────────────────────────

/** A stored type that isn't offered is kept, with its value as plain text. */
export const UnavailableType: Story = {
    args: { types: ['str', 'num'], type: 'habool', value: 'on' },
    play: async ({ canvasElement, userEvent }) => {
        const el = typedInput(canvasElement);
        await expect(textInput(el).value).toBe('on');
        await expect(selectButton(typeSelect(el)).textContent).toContain(
            'habool (unavailable)',
        );

        await pick(userEvent, typeSelect(el), 'str');
        await waitFor(() => expect(el.type).toBe('str'));
        await expect(textInput(el).value).toBe('on');
    },
};

// ─── All Built-in Types ─────────────────────────────────────────────────────

/** Grid showing every one of the 15 built-in types side by side. */
export const AllBuiltinTypes: Story = {
    render: () => html`
        <div
            style="display: flex; flex-direction: column; gap: 12px; padding: 20px; background: #f6f6f6;"
        >
            <h3 style="margin: 0; color: #c00000;">All Built-in Types</h3>

            <div
                style="display: grid; grid-template-columns: 120px 1fr; gap: 8px; align-items: center;"
            >
                <label style="font-weight: 500;">msg:</label>
                <ha-ws-typed-input
                    .types=${['msg']}
                    type="msg"
                    value="payload"
                ></ha-ws-typed-input>

                <label style="font-weight: 500;">flow:</label>
                <ha-ws-typed-input
                    .types=${['flow']}
                    type="flow"
                    value="count"
                ></ha-ws-typed-input>

                <label style="font-weight: 500;">global:</label>
                <ha-ws-typed-input
                    .types=${['global']}
                    type="global"
                    value="settings"
                ></ha-ws-typed-input>

                <label style="font-weight: 500;">str:</label>
                <ha-ws-typed-input
                    .types=${['str']}
                    type="str"
                    value="hello"
                ></ha-ws-typed-input>

                <label style="font-weight: 500;">num:</label>
                <ha-ws-typed-input
                    .types=${['num']}
                    type="num"
                    value="42"
                ></ha-ws-typed-input>

                <label style="font-weight: 500;">bool:</label>
                <ha-ws-typed-input
                    .types=${['bool']}
                    type="bool"
                    value="true"
                ></ha-ws-typed-input>

                <label style="font-weight: 500;">json:</label>
                <ha-ws-typed-input
                    .types=${['json']}
                    type="json"
                    value='{"key":"value"}'
                ></ha-ws-typed-input>

                <label style="font-weight: 500;">re:</label>
                <ha-ws-typed-input
                    .types=${['re']}
                    type="re"
                    value="^test.*$"
                ></ha-ws-typed-input>

                <label style="font-weight: 500;">date:</label>
                <ha-ws-typed-input
                    .types=${['date']}
                    type="date"
                    value=""
                ></ha-ws-typed-input>

                <label style="font-weight: 500;">jsonata:</label>
                <ha-ws-typed-input
                    .types=${['jsonata']}
                    type="jsonata"
                    value="payload.price * 1.1"
                ></ha-ws-typed-input>

                <label style="font-weight: 500;">bin:</label>
                <ha-ws-typed-input
                    .types=${['bin']}
                    type="bin"
                    value="[72,101,108,108,111]"
                ></ha-ws-typed-input>

                <label style="font-weight: 500;">env:</label>
                <ha-ws-typed-input
                    .types=${['env']}
                    type="env"
                    value="NODE_ENV"
                ></ha-ws-typed-input>

                <label style="font-weight: 500;">cred:</label>
                <ha-ws-typed-input
                    .types=${['cred']}
                    type="cred"
                    value="__PWRD__"
                ></ha-ws-typed-input>

                <label style="font-weight: 500;">node:</label>
                <ha-ws-typed-input
                    .types=${['node']}
                    type="node"
                    value="node-inject-1"
                ></ha-ws-typed-input>

                <label style="font-weight: 500;">conf-types:</label>
                <ha-ws-typed-input
                    .types=${['conf-types']}
                    type="conf-types"
                    value=""
                ></ha-ws-typed-input>
            </div>
        </div>
    `,
};

// ─── Expand Editors ─────────────────────────────────────────────────────────

/** Types with expand buttons: JSON, JSONata, Buffer. Click the ellipsis to open. */
export const ExpandEditors: Story = {
    render: () => html`
        <div
            style="display: flex; flex-direction: column; gap: 16px; padding: 20px;"
        >
            <div>
                <label
                    style="display: block; margin-bottom: 4px; font-weight: bold;"
                    >JSON (expand):</label
                >
                <ha-ws-typed-input
                    .types=${['json', 'str', 'num']}
                    type="json"
                    value='{"name":"test","count":42}'
                    @value-changed=${(e: CustomEvent) => {
                        // eslint-disable-next-line no-console
                        console.log('JSON changed:', e.detail);
                    }}
                ></ha-ws-typed-input>
            </div>

            <div>
                <label
                    style="display: block; margin-bottom: 4px; font-weight: bold;"
                    >JSONata (expand):</label
                >
                <ha-ws-typed-input
                    .types=${['jsonata', 'str']}
                    type="jsonata"
                    value="payload.price * payload.quantity"
                    @value-changed=${(e: CustomEvent) => {
                        // eslint-disable-next-line no-console
                        console.log('JSONata changed:', e.detail);
                    }}
                ></ha-ws-typed-input>
            </div>

            <div>
                <label
                    style="display: block; margin-bottom: 4px; font-weight: bold;"
                    >Buffer (expand):</label
                >
                <ha-ws-typed-input
                    .types=${['bin', 'str', 'num']}
                    type="bin"
                    value="[72,101,108,108,111]"
                    style="width: 400px;"
                    @value-changed=${(e: CustomEvent) => {
                        // eslint-disable-next-line no-console
                        console.log('Buffer changed:', e.detail);
                    }}
                ></ha-ws-typed-input>
            </div>
        </div>
    `,
};

// ─── Autocomplete ───────────────────────────────────────────────────────────

/** Types with autocomplete: msg properties, flow/global context keys, env variables. */
export const AutoComplete: Story = {
    render: () => html`
        <div style="padding: 20px;">
            <h3 style="margin: 0 0 16px 0;">Autocomplete Demo</h3>
            <p style="margin: 0 0 12px 0; color: #666; font-size: 13px;">
                Click an input or press arrow-down to see autocomplete
                suggestions. Type to filter.
            </p>

            <div style="display: flex; flex-direction: column; gap: 12px;">
                <div>
                    <label
                        style="display: inline-block; width: 100px; font-weight: 500;"
                        >msg.</label
                    >
                    <ha-ws-typed-input
                        .types=${['msg', 'str', 'num']}
                        type="msg"
                        value="payload"
                        style="width: 300px;"
                        @value-changed=${(e: CustomEvent) => {
                            const output =
                                document.getElementById('ac-output-msg');
                            if (output)
                                output.textContent = JSON.stringify(
                                    e.detail,
                                    null,
                                    2,
                                );
                        }}
                    ></ha-ws-typed-input>
                    <pre
                        id="ac-output-msg"
                        style="margin: 4px 0 0 100px; font-size: 12px; color: #666;"
                    ></pre>
                </div>

                <div>
                    <label
                        style="display: inline-block; width: 100px; font-weight: 500;"
                        >flow.</label
                    >
                    <ha-ws-typed-input
                        .types=${['flow', 'global', 'msg']}
                        type="flow"
                        value=""
                        style="width: 300px;"
                        @value-changed=${(e: CustomEvent) => {
                            const output =
                                document.getElementById('ac-output-flow');
                            if (output)
                                output.textContent = JSON.stringify(
                                    e.detail,
                                    null,
                                    2,
                                );
                        }}
                    ></ha-ws-typed-input>
                    <pre
                        id="ac-output-flow"
                        style="margin: 4px 0 0 100px; font-size: 12px; color: #666;"
                    ></pre>
                </div>

                <div>
                    <label
                        style="display: inline-block; width: 100px; font-weight: 500;"
                        >env</label
                    >
                    <ha-ws-typed-input
                        .types=${['env', 'str']}
                        type="env"
                        value=""
                        style="width: 300px;"
                        @value-changed=${(e: CustomEvent) => {
                            const output =
                                document.getElementById('ac-output-env');
                            if (output)
                                output.textContent = JSON.stringify(
                                    e.detail,
                                    null,
                                    2,
                                );
                        }}
                    ></ha-ws-typed-input>
                    <pre
                        id="ac-output-env"
                        style="margin: 4px 0 0 100px; font-size: 12px; color: #666;"
                    ></pre>
                </div>
            </div>
        </div>
    `,
};

// ─── Context Stores ─────────────────────────────────────────────────────────

/** Flow and global types with context store selector. */
export const ContextStores: Story = {
    render: () => {
        const makeHandler = (id: string) => (e: CustomEvent) => {
            const output = document.getElementById(id);
            if (output) {
                output.textContent = JSON.stringify(e.detail, null, 2);
            }
        };

        return html`
            <div
                style="display: flex; flex-direction: column; gap: 16px; padding: 20px; background: #f6f6f6;"
            >
                <h3 style="margin-top: 0; color: #c00000;">
                    Context Stores Demo
                </h3>
                <p style="color: #666;">
                    Flow and global types with context store dropdown on the
                    right.
                </p>

                <div>
                    <label
                        style="display: block; margin-bottom: 4px; font-weight: bold;"
                        >Flow context (with stores):</label
                    >
                    <ha-ws-typed-input
                        .types=${['flow', 'global', 'str', 'num']}
                        type="flow"
                        value="myVariable"
                        style="width: 400px;"
                        @value-changed=${makeHandler('ctx-output-1')}
                    ></ha-ws-typed-input>
                    <pre
                        id="ctx-output-1"
                        style="margin: 4px 0 0; padding: 8px; background: white; border: 1px solid #ccc; border-radius: 4px; font-family: monospace; font-size: 13px;"
                    >
{ "type": "flow", "value": "myVariable" }</pre>
                </div>

                <div>
                    <label
                        style="display: block; margin-bottom: 4px; font-weight: bold;"
                        >Global context (with store in value):</label
                    >
                    <ha-ws-typed-input
                        .types=${['flow', 'global', 'str']}
                        type="global"
                        value="#:(memory)::settings"
                        style="width: 400px;"
                        @value-changed=${makeHandler('ctx-output-2')}
                    ></ha-ws-typed-input>
                    <pre
                        id="ctx-output-2"
                        style="margin: 4px 0 0; padding: 8px; background: white; border: 1px solid #ccc; border-radius: 4px; font-family: monospace; font-size: 13px;"
                    >
{ "type": "global", "value": "#:(memory)::settings" }</pre>
                </div>
            </div>
        `;
    },
};

// ─── Credentials ────────────────────────────────────────────────────────────

/** Credential type: stored password (click pencil to edit) and empty new password. */
export const Credentials: Story = {
    render: () => html`
        <div
            style="display: flex; flex-direction: column; gap: 16px; padding: 20px;"
        >
            <div>
                <label
                    style="display: block; margin-bottom: 4px; font-weight: bold;"
                    >Credential (stored — click pencil to edit):</label
                >
                <ha-ws-typed-input
                    .types=${['cred']}
                    type="cred"
                    value="__PWRD__"
                    style="width: 300px;"
                    @value-changed=${(e: CustomEvent) => {
                        const output = document.getElementById('cred-output-1');
                        if (output)
                            output.textContent = JSON.stringify(
                                e.detail,
                                null,
                                2,
                            );
                    }}
                ></ha-ws-typed-input>
                <pre
                    id="cred-output-1"
                    style="margin: 4px 0 0; padding: 8px; background: white; border: 1px solid #ccc; border-radius: 4px; font-size: 12px;"
                >
{ "type": "cred", "value": "__PWRD__" }</pre>
            </div>

            <div>
                <label
                    style="display: block; margin-bottom: 4px; font-weight: bold;"
                    >Credential (empty — enter new password):</label
                >
                <ha-ws-typed-input
                    .types=${['cred']}
                    type="cred"
                    value=""
                    style="width: 300px;"
                    @value-changed=${(e: CustomEvent) => {
                        const output = document.getElementById('cred-output-2');
                        if (output)
                            output.textContent = JSON.stringify(
                                e.detail,
                                null,
                                2,
                            );
                    }}
                ></ha-ws-typed-input>
                <pre
                    id="cred-output-2"
                    style="margin: 4px 0 0; padding: 8px; background: white; border: 1px solid #ccc; border-radius: 4px; font-size: 12px;"
                >
{ "type": "cred", "value": "" }</pre>
            </div>
        </div>
    `,
};

// ─── Node Picker ────────────────────────────────────────────────────────────

/** Node type: known ID shows color swatch + label; unknown/empty shows text input with expand. */
export const NodePicker: Story = {
    render: () => html`
        <div
            style="display: flex; flex-direction: column; gap: 16px; padding: 20px;"
        >
            <div>
                <label
                    style="display: block; margin-bottom: 4px; font-weight: bold;"
                    >Node (known ID — shows color swatch + label):</label
                >
                <ha-ws-typed-input
                    .types=${['node']}
                    type="node"
                    value="node-function-1"
                    style="width: 300px;"
                    @value-changed=${(e: CustomEvent) => {
                        const output = document.getElementById('node-output-1');
                        if (output)
                            output.textContent = JSON.stringify(
                                e.detail,
                                null,
                                2,
                            );
                    }}
                ></ha-ws-typed-input>
                <pre
                    id="node-output-1"
                    style="margin: 4px 0 0; padding: 8px; background: white; border: 1px solid #ccc; border-radius: 4px; font-size: 12px;"
                >
{ "type": "node", "value": "node-function-1" }</pre>
            </div>

            <div>
                <label
                    style="display: block; margin-bottom: 4px; font-weight: bold;"
                    >Node (empty — text input with expand):</label
                >
                <ha-ws-typed-input
                    .types=${['node', 'str']}
                    type="node"
                    value=""
                    style="width: 300px;"
                    @value-changed=${(e: CustomEvent) => {
                        // eslint-disable-next-line no-console
                        console.log('Node changed:', e.detail);
                    }}
                ></ha-ws-typed-input>
            </div>
        </div>
    `,
};

// ─── Config Node Types ──────────────────────────────────────────────────────

/** Config node type dropdown, populated from the registry mock. */
export const ConfigNodeTypes: Story = {
    render: () => html`
        <div style="padding: 20px;">
            <h3 style="margin: 0 0 16px 0;">Config Node Type</h3>
            <p style="margin: 0 0 12px 0; color: #666; font-size: 13px;">
                Dropdown shows available config node types from the registry
                (mocked).
            </p>
            <ha-ws-typed-input
                .types=${['conf-types']}
                type="conf-types"
                value=""
                style="width: 300px;"
                @value-changed=${(e: CustomEvent) => {
                    // eslint-disable-next-line no-console
                    console.log('Config type changed:', e.detail);
                }}
            ></ha-ws-typed-input>
        </div>
    `,
};

// ─── Option Types ───────────────────────────────────────────────────────────

/** Types using option selects: date (timestamp format), boolean, and custom options. */
export const OptionTypes: Story = {
    render: () => html`
        <div
            style="display: flex; flex-direction: column; gap: 16px; padding: 20px;"
        >
            <div>
                <label
                    style="display: block; margin-bottom: 4px; font-weight: bold;"
                    >Date (timestamp format):</label
                >
                <ha-ws-typed-input
                    .types=${['date']}
                    type="date"
                    value=""
                    style="width: 350px;"
                ></ha-ws-typed-input>
            </div>

            <div>
                <label
                    style="display: block; margin-bottom: 4px; font-weight: bold;"
                    >Boolean:</label
                >
                <ha-ws-typed-input
                    .types=${['bool']}
                    type="bool"
                    value="true"
                    style="width: 350px;"
                ></ha-ws-typed-input>
            </div>

            <div>
                <label
                    style="display: block; margin-bottom: 4px; font-weight: bold;"
                    >Custom options (status):</label
                >
                <ha-ws-typed-input
                    .types=${[
                        {
                            value: 'status',
                            label: 'status',
                            icon: svgIconInfo,
                            options: [
                                { value: 'text', label: 'Status Text' },
                                { value: 'fill', label: 'Fill Color' },
                                { value: 'shape', label: 'Shape' },
                            ],
                            hasValue: false,
                        },
                    ]}
                    type="status"
                    value="text"
                    style="width: 350px;"
                ></ha-ws-typed-input>
            </div>
        </div>
    `,
};

// ─── Multi-Select ───────────────────────────────────────────────────────────

/** Multi-select dropdown with checkboxes — stores values as CSV. */
export const MultiSelect: Story = {
    render: () => html`
        <div
            style="display: flex; flex-direction: column; gap: 16px; padding: 20px;"
        >
            <div>
                <label
                    style="display: block; margin-bottom: 4px; font-weight: bold;"
                >
                    Multi-select (pick multiple items):
                </label>
                <ha-ws-typed-input
                    .types=${[
                        {
                            value: 'methods',
                            label: 'methods',
                            icon: FA_ICONS.cog,
                            options: [
                                { value: 'GET', label: 'GET' },
                                { value: 'POST', label: 'POST' },
                                { value: 'PUT', label: 'PUT' },
                                { value: 'DELETE', label: 'DELETE' },
                                { value: 'PATCH', label: 'PATCH' },
                            ],
                            multiple: true,
                            hasValue: false,
                        },
                    ]}
                    type="methods"
                    value="GET,POST"
                    style="width: 350px;"
                    @value-changed=${(e: CustomEvent) => {
                        const output = document.getElementById('multi-output');
                        if (output)
                            output.textContent = JSON.stringify(
                                e.detail,
                                null,
                                2,
                            );
                    }}
                ></ha-ws-typed-input>
                <pre
                    id="multi-output"
                    style="margin: 4px 0 0; padding: 8px; background: white; border: 1px solid #ccc; border-radius: 4px; font-size: 12px;"
                >
{ "type": "methods", "value": "GET,POST" }</pre>
            </div>
        </div>
    `,
};

// ─── Custom Types ───────────────────────────────────────────────────────────

/** Custom type definitions with a mix of SVG icons, Font Awesome glyphs, and text-only labels. */
export const CustomTypes: Story = {
    args: {
        types: [
            { value: 'msg', label: 'msg.', icon: svgIconMsg },
            { value: 'flow', label: 'flow.', icon: svgIconFlow },
            { value: 'global', label: 'global.', icon: svgIconGlobal },
            { value: 'str', label: 'string', icon: svgIconStr },
            { value: 'num', label: 'number', icon: svgIconNum },
            { value: 'database', label: 'database', icon: FA_ICONS.database },
            { value: 'lock', label: 'lock', icon: FA_ICONS.lock },
            {
                value: 'bool',
                label: 'boolean',
                icon: svgIconBool,
                hasValue: false,
                options: [
                    { value: 'true', label: 'true' },
                    { value: 'false', label: 'false' },
                ],
            },
            { value: 'json', label: 'JSON', icon: svgIconJson },
            {
                value: 'custom',
                label: 'Custom Type',
                icon: svgIconStar,
                hasValue: true,
            },
        ],
        type: 'msg',
        value: 'payload',
    },
};

// ─── Validation ─────────────────────────────────────────────────────────────

/** Validation errors: invalid number and malformed JSON; JSONata needs Node-RED's parser. */
export const Validation: Story = {
    render: () => html`
        <div
            style="display: flex; flex-direction: column; gap: 16px; padding: 20px; background: #f6f6f6;"
        >
            <div>
                <label
                    style="display: block; margin-bottom: 4px; font-weight: bold;"
                >
                    Number (try entering text):
                </label>
                <ha-ws-typed-input
                    .types=${['num']}
                    type="num"
                    value="abc"
                ></ha-ws-typed-input>
            </div>

            <div>
                <label
                    style="display: block; margin-bottom: 4px; font-weight: bold;"
                >
                    JSON (try invalid JSON):
                </label>
                <ha-ws-typed-input
                    .types=${['json']}
                    type="json"
                    value="{invalid json"
                    style="width: 300px;"
                ></ha-ws-typed-input>
            </div>

            <div>
                <label
                    style="display: block; margin-bottom: 4px; font-weight: bold;"
                >
                    JSONata (parser unavailable in Storybook — no error):
                </label>
                <ha-ws-typed-input
                    .types=${['jsonata']}
                    type="jsonata"
                    value="$sum(payload.values"
                    style="width: 300px;"
                ></ha-ws-typed-input>
            </div>
        </div>
    `,
    play: async ({ canvasElement, userEvent, step }) => {
        const [num, json, jsonata] = [0, 1, 2].map((i) =>
            typedInput(canvasElement, i),
        );

        await step(
            'invalid number and JSON show errors without a JSONata parser',
            async () => {
                for (const el of [num, json]) {
                    await waitFor(() =>
                        expect(errorTooltip(el)).not.toBeNull(),
                    );
                    await expect(el.validate()).toBe(false);
                }
                expect(errorTooltip(jsonata)).toBeNull();
                await expect(jsonata.validate()).toBe(true);
            },
        );

        await step(
            'fixing the JSON clears its error and leaves the others',
            async () => {
                await retype(userEvent, textInput(json), '{{"ok":true}');
                await waitFor(() => expect(errorTooltip(json)).toBeNull());
                await expect(json.validate()).toBe(true);
                await expect(errorTooltip(num)).not.toBeNull();
            },
        );
    },
};

// ─── Node-RED Theme ─────────────────────────────────────────────────────────

/** Realistic Node-RED property configuration layout with SVG icons. */
export const NodeREDTheme: Story = {
    render: () => html`
        <div
            style="background: #f6f6f6; padding: 20px; border: 1px solid #ccc;"
        >
            <div style="background: white; padding: 16px; border-radius: 4px;">
                <h3 style="margin: 0 0 16px 0; color: #c00000;">
                    Node-RED Property Configuration (SVG Icons)
                </h3>

                <div style="margin-bottom: 12px;">
                    <label
                        style="display: inline-block; width: 120px; font-weight: 500;"
                        >Topic:</label
                    >
                    <ha-ws-typed-input
                        .types=${[
                            { value: 'msg', label: 'msg.', icon: svgIconMsg },
                            { value: 'str', label: 'string', icon: svgIconStr },
                        ]}
                        type="str"
                        value="sensor/temperature"
                        style="width: 300px;"
                    ></ha-ws-typed-input>
                </div>

                <div style="margin-bottom: 12px;">
                    <label
                        style="display: inline-block; width: 120px; font-weight: 500;"
                        >Payload:</label
                    >
                    <ha-ws-typed-input
                        .types=${[
                            { value: 'msg', label: 'msg.', icon: svgIconMsg },
                            { value: 'str', label: 'string', icon: svgIconStr },
                            { value: 'num', label: 'number', icon: svgIconNum },
                            {
                                value: 'bool',
                                label: 'boolean',
                                icon: svgIconBool,
                                hasValue: false,
                                options: [
                                    { value: 'true', label: 'true' },
                                    { value: 'false', label: 'false' },
                                ],
                            },
                            { value: 'json', label: 'JSON', icon: svgIconJson },
                            {
                                value: 'date',
                                label: 'timestamp',
                                icon: svgIconClock,
                                options: [
                                    { value: '', label: 'milliseconds' },
                                    { value: 'iso', label: 'ISO 8601' },
                                ],
                            },
                        ]}
                        type="msg"
                        value="payload"
                        style="width: 300px;"
                    ></ha-ws-typed-input>
                </div>

                <div style="margin-bottom: 12px;">
                    <label
                        style="display: inline-block; width: 120px; font-weight: 500;"
                        >Delay:</label
                    >
                    <ha-ws-typed-input
                        .types=${[
                            { value: 'num', label: 'number', icon: svgIconNum },
                            { value: 'msg', label: 'msg.', icon: svgIconMsg },
                            {
                                value: 'flow',
                                label: 'flow.',
                                icon: svgIconFlow,
                                hasValue: true,
                            },
                            {
                                value: 'global',
                                label: 'global.',
                                icon: svgIconGlobal,
                                hasValue: true,
                            },
                        ]}
                        type="num"
                        value="1000"
                        style="width: 300px;"
                    ></ha-ws-typed-input>
                </div>

                <div style="margin-bottom: 12px;">
                    <label
                        style="display: inline-block; width: 120px; font-weight: 500;"
                        >Expression:</label
                    >
                    <ha-ws-typed-input
                        .types=${[
                            {
                                value: 'jsonata',
                                label: 'expression',
                                icon: svgIconExpr,
                            },
                            { value: 'msg', label: 'msg.', icon: svgIconMsg },
                            { value: 'str', label: 'string', icon: svgIconStr },
                        ]}
                        type="jsonata"
                        value="$sum(payload.values)"
                        style="width: 300px;"
                    ></ha-ws-typed-input>
                </div>
            </div>
        </div>
    `,
};

// ─── States ─────────────────────────────────────────────────────────────────

/** Disabled state — no interaction possible. */
export const Disabled: Story = {
    args: {
        types: ['str', 'num', 'bool'],
        type: 'str',
        value: 'Disabled input',
        disabled: true,
    },
    play: async ({ canvasElement }) => {
        const el = typedInput(canvasElement);
        await expect(textInput(el)).toBeDisabled();
        await expect(textInput(el)).toHaveValue('Disabled input');
        await expect(typeSelect(el).hasAttribute('disabled')).toBe(true);
    },
};

// ─── Interactive ────────────────────────────────────────────────────────────

/** Live output panel — change type and value to see emitted events. */
export const Interactive: Story = {
    render: () => {
        const handleChange = (e: CustomEvent) => {
            const output = document.getElementById('output');
            if (output) {
                output.textContent = JSON.stringify(e.detail, null, 2);
            }
        };

        return html`
            <div style="padding: 20px; background: #f6f6f6;">
                <h3 style="margin-top: 0; color: #c00000;">
                    Interactive Typed Input
                </h3>
                <p style="color: #666;">
                    Change the type and value to see the output below.
                </p>

                <div style="margin: 20px 0;">
                    <ha-ws-typed-input
                        .types=${[
                            'msg',
                            'flow',
                            'global',
                            'str',
                            'num',
                            'bool',
                            'json',
                            'jsonata',
                            'bin',
                            'env',
                            'cred',
                            'node',
                            'conf-types',
                        ]}
                        type="msg"
                        value="payload"
                        style="width: 400px;"
                        @value-changed=${handleChange}
                    ></ha-ws-typed-input>
                </div>

                <div
                    style="background: white; padding: 16px; border-radius: 4px; border: 1px solid #ccc;"
                >
                    <h4 style="margin-top: 0;">Output:</h4>
                    <pre
                        id="output"
                        style="margin: 0; font-family: monospace; font-size: 13px;"
                    >
{
  "type": "msg",
  "value": "payload"
}</pre>
                </div>
            </div>
        `;
    },
};

/** A long option label ends in an ellipsis instead of leaving a narrow field. */
export const LongOptionInNarrowField: Story = {
    render: () =>
        html`<ha-ws-typed-input
            style="width: 200px"
            .types=${['date']}
            type="date"
            value=""
        ></ha-ws-typed-input>`,
    play: async ({ canvasElement }) => {
        const el = typedInput(canvasElement);
        await el.updateComplete;
        const option = el.shadowRoot!.querySelector(
            'ha-ws-select.option-select',
        )!;
        await waitFor(() =>
            expect(option.getBoundingClientRect().right).toBeLessThanOrEqual(
                el.getBoundingClientRect().right,
            ),
        );
    },
};
