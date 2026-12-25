import './HaCheckboxGroup.js';
import './HaColorField.js';
import './HaDateTimeField.js';
import './HaDurationField.js';
import './HaMediaField.js';
import './HaMediaList.js';
import './HaStructuredField.js';
import './HaTextArea.js';
import './HaTextList.js';
import '../FormRow/NRTextField.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    host,
    pick,
    retype,
    type SelectLike,
    shadow,
    shadowAll,
} from '../../test-helpers/play.js';
import type { HaPropertyCombobox } from '../HaPropertyCombobox/HaPropertyCombobox.js';

const meta: Meta = {
    title: 'Extended Components/Field widgets',
};
export default meta;

type Story = StoryObj;

interface Handlers {
    onValueChanged?: (value: unknown) => void;
}
const forward = (args: Handlers) => (e: CustomEvent) =>
    args.onValueChanged?.(e.detail.value);

export const CheckboxGroup: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-checkbox-group
            label="Modes"
            .items=${[
                { value: '1', label: 'Low', raw: 1 },
                { value: '2', label: 'Medium', raw: 2 },
                { value: '3', label: 'High', raw: 3 },
            ]}
            .value=${[2]}
            @value-changed=${forward(args)}
        ></ha-ws-checkbox-group>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const group = host(canvasElement, 'ha-ws-checkbox-group');
        const boxes = shadowAll<HTMLInputElement>(group, 'input');
        await expect(boxes.map((b) => b.checked)).toEqual([false, true, false]);
        await userEvent.click(boxes[2]);
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith([2, 3]),
        );
    },
};

export const ColorField: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-color-field
            label="Color"
            .value=${[255, 0, 0]}
            @value-changed=${forward(args)}
        ></ha-ws-color-field>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const field = host(canvasElement, 'ha-ws-color-field');
        const text = shadow<HTMLInputElement>(field, 'input#control');
        await expect(text.value).toBe('255, 0, 0');
        await retype(userEvent, text, '0, 128, 255');
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith([0, 128, 255]),
        );
    },
};

export const DateField: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-datetime-field
            label="Date"
            kind="date"
            .value=${'2026-03-04'}
            @value-changed=${forward(args)}
        ></ha-ws-datetime-field>`,
    play: async ({ args, canvasElement }) => {
        const field = host(canvasElement, 'ha-ws-datetime-field');
        const input = shadow<HTMLInputElement>(field, 'input#control');
        await expect(input.value).toBe('2026-03-04');
        input.value = '2026-05-06';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith('2026-05-06'),
        );
    },
};

export const TimeFieldWithExpression: Story = {
    render: () =>
        html`<ha-ws-datetime-field
            label="Time"
            kind="time"
            .value=${'{{ now() }}'}
        ></ha-ws-datetime-field>`,
    play: async ({ canvasElement }) => {
        const field = host(canvasElement, 'ha-ws-datetime-field');
        const input = shadow<HTMLInputElement>(field, 'input#control');
        // a value the input cannot show is kept, not shown
        await expect(input.value).toBe('');
    },
};

export const DurationField: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-duration-field
            label="Duration"
            .value=${{ minutes: 1 }}
            @value-changed=${forward(args)}
        ></ha-ws-duration-field>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const field = host(canvasElement, 'ha-ws-duration-field');
        const input = shadow<HTMLInputElement>(field, 'input#control');
        const unit = shadow<SelectLike>(field, 'ha-ws-select');
        await expect(input.value).toBe('1');
        await expect(unit.value).toBe('minutes');
        await retype(userEvent, input, '5');
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith({
                minutes: 5,
            }),
        );
        await pick(userEvent, unit, 'hours');
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith({ hours: 5 }),
        );
    },
};

/** Several units can't be one amount: kept, and shown as the placeholder. */
export const DurationFieldSeveralUnits: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-duration-field
            label="Duration"
            .value=${{ hours: 1, minutes: 5, seconds: 30 }}
            @value-changed=${forward(args)}
        ></ha-ws-duration-field>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const field = host(canvasElement, 'ha-ws-duration-field');
        const input = shadow<HTMLInputElement>(field, 'input#control');
        await expect(input.value).toBe('');
        await expect(input.placeholder).toBe('1h 5m 30s');
        await expect(args.onValueChanged).not.toHaveBeenCalled();
        await retype(userEvent, input, '90');
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith({
                seconds: 90,
            }),
        );
    },
};

export const DurationFieldEmpty: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-duration-field
            label="Duration"
            @value-changed=${forward(args)}
        ></ha-ws-duration-field>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const field = host(canvasElement, 'ha-ws-duration-field');
        const input = shadow<HTMLInputElement>(field, 'input#control');
        // a unit picked before any amount changes nothing stored
        await pick(
            userEvent,
            shadow<SelectLike>(field, 'ha-ws-select'),
            'hours',
        );
        await expect(args.onValueChanged).not.toHaveBeenCalled();
        await retype(userEvent, input, '2');
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith({ hours: 2 }),
        );
    },
};

export const TextArea: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-textarea-field
            label="Message"
            .value=${'line one'}
            @value-changed=${forward(args)}
        ></ha-ws-textarea-field>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const field = host(canvasElement, 'ha-ws-textarea-field');
        const area = shadow<HTMLTextAreaElement>(field, 'textarea');
        await expect(area.value).toBe('line one');
        await userEvent.type(area, '!');
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith('line one!'),
        );
    },
};

export const TextList: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-text-list
            label="Targets"
            .value=${['one', 'two']}
            @value-changed=${forward(args)}
        ></ha-ws-text-list>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const list = host(canvasElement, 'ha-ws-text-list');
        const editable = shadow(list, 'ha-ws-editable-list');
        const fields = shadowAll(editable, 'ha-ws-text-field');
        await expect(fields).toHaveLength(2);
        const input = shadow<HTMLInputElement>(fields[0], 'input');
        await expect(input.value).toBe('one');
        await retype(userEvent, input, 'uno');
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith([
                'uno',
                'two',
            ]),
        );
        await userEvent.click(shadow(editable, 'button.add'));
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith([
                'uno',
                'two',
                '',
            ]),
        );
    },
};

export const TextListWithSuggestions: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-text-list
            label="Statistics"
            suggest
            .items=${[
                {
                    value: 'sensor.energy',
                    label: 'Energy',
                    description: 'sensor.energy',
                },
                {
                    value: 'sensor.water',
                    label: 'Water',
                    description: 'sensor.water',
                },
            ]}
            .value=${['sensor.energy', 'sensor.gas']}
            @value-changed=${forward(args)}
        ></ha-ws-text-list>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const list = host(canvasElement, 'ha-ws-text-list');
        const editable = shadow(list, 'ha-ws-editable-list');
        const rows = shadowAll<HaPropertyCombobox>(
            editable,
            'ha-ws-property-combobox',
        );
        await expect(rows).toHaveLength(2);
        // the name of a known value shows under its box
        await expect(rows[0].helper).toBe('Energy');
        await expect(rows[1].helper).toBeFalsy();
        const combobox = shadow<HTMLElement>(rows[1], 'ha-ws-combobox');
        const input = shadow<HTMLInputElement>(combobox, 'input');
        await retype(userEvent, input, 'Water');
        await userEvent.tab();
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith([
                'sensor.energy',
                'sensor.water',
            ]),
        );
    },
};

export const PasswordWithSuffix: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-text-field
            label="Secret"
            type="password"
            suffix="chars"
            value="hunter2"
            @value-changed=${forward(args)}
        ></ha-ws-text-field>`,
    play: async ({ canvasElement }) => {
        const field = host(canvasElement, 'ha-ws-text-field');
        await expect(shadow<HTMLInputElement>(field, 'input').type).toBe(
            'password',
        );
        await expect(shadow(field, '.suffix').textContent).toBe('chars');
    },
};

export const DurationWithMillisecondsAndNegative: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-duration-field
            label="Offset"
            enable-day
            enable-millisecond
            allow-negative
            .value=${{ milliseconds: -500 }}
            @value-changed=${forward(args)}
        ></ha-ws-duration-field>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const field = host(canvasElement, 'ha-ws-duration-field');
        const input = shadow<HTMLInputElement>(field, 'input#control');
        const unit = shadow<SelectLike>(field, 'ha-ws-select');
        await expect(input.value).toBe('-500');
        await expect(unit.value).toBe('milliseconds');
        await expect(input.min).toBe('');
        await pick(userEvent, unit, 'days');
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith({
                days: -500,
            }),
        );
    },
};

export const MediaField: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-media-field
            label="Media"
            .value=${{
                media_content_type: 'music',
                metadata: { browse_entity_id: 'media_player.ryzen' },
            }}
            @value-changed=${forward(args)}
        ></ha-ws-media-field>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const field = host(canvasElement, 'ha-ws-media-field');
        const id = shadow<HTMLInputElement>(field, 'input#control');
        await expect(
            shadow<HTMLInputElement>(field, 'input#media_content_type').value,
        ).toBe('music');
        await retype(userEvent, id, 'media-source://local/a.mp3');
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith({
                media_content_type: 'music',
                metadata: { browse_entity_id: 'media_player.ryzen' },
                media_content_id: 'media-source://local/a.mp3',
            }),
        );
    },
};

export const MediaList: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-media-list
            label="Attachments"
            .value=${{
                media_content_id: 'media-source://local/a.png',
                media_content_type: 'image/png',
            }}
            @value-changed=${forward(args)}
        ></ha-ws-media-list>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const list = host(canvasElement, 'ha-ws-media-list');
        const editable = shadow(list, 'ha-ws-editable-list');
        const rows = () => shadowAll(editable, 'ha-ws-media-field');
        const box = (row: number, id: string) =>
            shadow<HTMLInputElement>(rows()[row], `input#${id}`);
        const first = {
            media_content_id: 'media-source://local/a.png',
            media_content_type: 'image/png',
        };
        await expect(rows()).toHaveLength(1);
        await expect(box(0, 'control').getAttribute('aria-label')).toBe(
            'Attachments 1: Media content ID',
        );
        await expect(args.onValueChanged).not.toHaveBeenCalled();

        // by keyboard: add a row, then fill its boxes
        shadow(editable, 'button.add').focus();
        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(rows()).toHaveLength(2));
        box(1, 'control').focus();
        await userEvent.keyboard('b');
        // `userEvent.tab()` doesn't walk into shadow roots
        box(1, 'media_content_type').focus();
        await userEvent.keyboard('text/plain');
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith([
                first,
                { media_content_id: 'b', media_content_type: 'text/plain' },
            ]),
        );

        // and remove the first one
        shadow(editable, 'button.remove').focus();
        await userEvent.keyboard('{Enter}');
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith([
                { media_content_id: 'b', media_content_type: 'text/plain' },
            ]),
        );
    },
};

export const MediaListEmpty: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-media-list
            label="Attachments"
            .value=${[]}
            @value-changed=${forward(args)}
        ></ha-ws-media-list>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const list = host(canvasElement, 'ha-ws-media-list');
        const editable = shadow(list, 'ha-ws-editable-list');
        await expect(shadowAll(editable, 'ha-ws-media-field')).toHaveLength(0);
        await userEvent.click(shadow(editable, 'button.add'));
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith([{}]),
        );
        await expect(shadowAll(editable, 'ha-ws-media-field')).toHaveLength(1);
    },
};

export const MediaListReadOnly: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-media-list
            label="Attachments"
            .value=${['media-source://local/a.png']}
            @value-changed=${forward(args)}
        ></ha-ws-media-list>`,
    play: async ({ args, canvasElement }) => {
        const list = host(canvasElement, 'ha-ws-media-list');
        const field = shadow(list, 'ha-ws-media-field');
        const text = shadow<HTMLTextAreaElement>(field, 'textarea');
        await expect(text.readOnly).toBe(true);
        await expect(JSON.parse(text.value)).toEqual([
            'media-source://local/a.png',
        ]);
        await expect(
            list.shadowRoot!.querySelector('ha-ws-editable-list'),
        ).toBeNull();
        await expect(args.onValueChanged).not.toHaveBeenCalled();
    },
};

export const StructuredField: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-structured-field
            label="Data"
            .value=${{ entity_id: ['light.kitchen'] }}
            @value-changed=${forward(args)}
        ></ha-ws-structured-field>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const field = host(canvasElement, 'ha-ws-structured-field');
        const typed = shadow(field, 'ha-ws-typed-input');
        const input = shadow<HTMLInputElement>(typed, 'input');
        await expect(input.value).toBe('{"entity_id":["light.kitchen"]}');
        // `{{` types one `{`: user-event reads a single one as a key
        await retype(userEvent, input, '{{"a": 1}');
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith({ a: 1 }),
        );
        await retype(userEvent, input, '{{"a": ');
        await waitFor(() => {
            expect(args.onValueChanged).toHaveBeenLastCalledWith('{"a": ');
            expect(input.getAttribute('aria-invalid')).toBe('true');
        });
    },
};

export const StructuredFieldWithString: StoryObj<Handlers> = {
    args: { onValueChanged: fn() },
    render: (args) =>
        html`<ha-ws-structured-field
            label="Command"
            allow-string
            .value=${'Play'}
            @value-changed=${forward(args)}
        ></ha-ws-structured-field>`,
    play: async ({ args, canvasElement, userEvent }) => {
        const field = host(canvasElement, 'ha-ws-structured-field');
        const typed = shadow(field, 'ha-ws-typed-input');
        const input = shadow<HTMLInputElement>(typed, 'input');
        // a stored string starts on str, and plain text stays a string
        await expect(input.value).toBe('Play');
        await retype(userEvent, input, '123');
        await waitFor(() =>
            expect(args.onValueChanged).toHaveBeenLastCalledWith('123'),
        );
        await expect(input.getAttribute('aria-invalid')).toBeNull();
    },
};
