import './HaCustomOutputList.js';

import type { CustomOutput } from '@ha-websocket/migrations';
import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn } from 'storybook/test';

import { host, shadow } from '../../test-helpers/play.js';
import type { NREditableList } from '../NREditableList/NREditableList.js';
import type { HaCustomOutputList } from './HaCustomOutputList.js';

interface Args {
    value: CustomOutput[];
    onChange?: (value: unknown) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/Custom output list',
    args: { value: [], onChange: fn() },
    render: (args) =>
        html`<ha-ws-custom-output-list
            label="Custom outputs"
            .value=${args.value}
            @change=${(e: CustomEvent) => args.onChange?.(e.detail.value)}
        ></ha-ws-custom-output-list>`,
};
export default meta;

type Story = StoryObj<Args>;

export const Empty: Story = {};

export const AddedOutput: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const el = host<HaCustomOutputList>(
            canvasElement,
            'ha-ws-custom-output-list',
        );
        await el.updateComplete;
        const rows = shadow<NREditableList>(el, 'ha-ws-editable-list');

        await userEvent.click(shadow(rows, '.add'));

        await expect(args.onChange).toHaveBeenLastCalledWith([
            expect.objectContaining({ comparatorPropertyType: 'always' }),
        ]);
        await expect(el.portMap).toEqual({ 0: 0, 1: 1, 2: 2 });
    },
};
