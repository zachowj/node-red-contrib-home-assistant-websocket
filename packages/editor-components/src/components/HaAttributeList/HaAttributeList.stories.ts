import './HaAttributeList.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn } from 'storybook/test';

import { host, retype, shadow } from '../../test-helpers/play.js';
import type { EntityAttribute, HaAttributeList } from './HaAttributeList.js';

interface Args {
    value: EntityAttribute[];
    onChange?: (value: unknown) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/Attribute list',
    args: {
        value: [{ property: 'unit', value: 'C', valueType: 'str' }],
        onChange: fn(),
    },
    render: (args) =>
        html`<ha-ws-attribute-list
            label="Attribute"
            sortable
            .value=${args.value}
            @change=${(e: CustomEvent) => args.onChange?.(e.detail.value)}
        ></ha-ws-attribute-list>`,
};
export default meta;

type Story = StoryObj<Args>;

const list = (canvasElement: HTMLElement) =>
    host<HaAttributeList>(canvasElement, 'ha-ws-attribute-list');

export const Attributes: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const el = list(canvasElement);

        await retype(
            userEvent,
            shadow<HTMLInputElement>(el, 'input'),
            'device_class',
        );
        await expect(args.onChange).toHaveBeenLastCalledWith([
            { property: 'device_class', value: 'C', valueType: 'str' },
        ]);
    },
};

export const Empty: Story = { args: { value: [] } };
