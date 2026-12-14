import './HaTargetList.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import {
    entities,
    installFakeHaDataSource,
} from '../../test-helpers/fake-ha-data-source.js';
import { host, retype, shadow, shadowAll } from '../../test-helpers/play.js';
import type { HaTargetList, Targets, TargetType } from './HaTargetList.js';

function installHome() {
    const fake = installFakeHaDataSource();
    fake.set(
        'demo',
        'entities',
        entities(
            ['binary_sensor.back_door', 'Back door'],
            ['light.hall', 'Hall light'],
            ['sensor.front_door', 'Front door'],
        ),
    );
    fake.set('demo', 'areas', [{ area_id: 'kitchen', name: 'Kitchen' }]);
    fake.set('demo', 'devices', [
        { id: '4f1c2a', name: 'Ceiling light', area_id: 'kitchen' },
    ]);
    fake.set('demo', 'floors', [{ floor_id: 'ground', name: 'Ground floor' }]);
    fake.set('demo', 'labels', [{ label_id: 'night', name: 'Night mode' }]);
}

interface Args {
    label: string;
    types: TargetType[];
    value: Targets;
    onChange?: (value: Targets) => void;
}

const meta: Meta<Args> = {
    title: 'Home Assistant/Target list',
    args: {
        label: 'Entities',
        types: ['entity', 'substring', 'regex'],
        value: { entity: ['light.hall'], substring: ['_door'], regex: [] },
        onChange: fn(),
    },
    beforeEach: installHome,
    render: (args) =>
        html`<ha-ws-target-list
            server-id="demo"
            .label=${args.label}
            .types=${args.types}
            .value=${args.value}
            @change=${(e: CustomEvent) => args.onChange?.(e.detail.value)}
        ></ha-ws-target-list>`,
};
export default meta;

type Story = StoryObj<Args>;

const target = (canvasElement: HTMLElement) =>
    host<HaTargetList>(canvasElement, 'ha-ws-target-list');

const list = (canvasElement: HTMLElement) =>
    shadow(target(canvasElement), 'ha-ws-editable-list');

export const Entities: Story = {
    play: async ({ args, canvasElement, userEvent }) => {
        const rows = list(canvasElement);

        await userEvent.click(shadow(rows, 'details summary'));
        const matches = () =>
            shadowAll(
                shadow(rows, 'details ha-ws-entity-matches'),
                '[role="option"]',
            );
        await waitFor(() =>
            expect(matches().map((option) => option.dataset.value)).toEqual([
                'binary_sensor.back_door',
                'sensor.front_door',
            ]),
        );
        // the matches are not to pick from
        await userEvent.click(matches()[0]);
        await expect(matches()[0]).toHaveAttribute('aria-selected', 'false');
        await expect(args.onChange).not.toHaveBeenCalled();

        await retype(userEvent, shadow(rows, 'input'), 'front');
        await waitFor(() => expect(matches()).toHaveLength(1));
        await expect(args.onChange).toHaveBeenLastCalledWith({
            entity: ['light.hall'],
            substring: ['front'],
            regex: [],
        });

        await userEvent.click(shadowAll(rows, '.add')[2]);
        await waitFor(() => expect(shadowAll(rows, 'input')).toHaveLength(2));
        await userEvent.type(shadowAll(rows, 'input')[1], '^light\\.');
        await expect(target(canvasElement).value.regex).toEqual(['^light\\.']);
    },
};

export const ActionTargets: Story = {
    args: {
        label: 'Targets',
        types: ['entity', 'device', 'area', 'floor', 'label'],
        value: {
            floor: ['ground'],
            area: ['kitchen'],
            device: ['4f1c2a'],
            entity: ['light.hall', '{{payload.entity_id}}'],
            label: ['night'],
        },
    },
    play: async ({ args, canvasElement, userEvent }) => {
        const rows = list(canvasElement);
        await expect(shadowAll(rows, 'li.row')).toHaveLength(6);

        await userEvent.click(shadowAll(rows, '.remove')[0]);
        await expect(args.onChange).toHaveBeenLastCalledWith(
            expect.objectContaining({ floor: [], area: ['kitchen'] }),
        );
    },
};

export const AllowedIds: Story = {
    args: {
        label: 'Targets',
        types: ['entity'],
        value: { entity: ['light.hall'] },
    },
    render: (args) =>
        html`<ha-ws-target-list
            server-id="demo"
            .label=${args.label}
            .types=${args.types}
            .value=${args.value}
            .allowedIds=${{ entity: ['sensor.front_door'] }}
        ></ha-ws-target-list>`,
    play: async ({ canvasElement, userEvent }) => {
        const picker = shadow(list(canvasElement), 'ha-ws-entity-selector');
        // the stored id stays, though it is not one to pick
        await expect(shadow(picker, '#control .name')).toHaveTextContent(
            'Hall light',
        );
        await userEvent.click(shadow<HTMLButtonElement>(picker, '#control'));
        await waitFor(() =>
            expect(
                shadowAll(picker, '[role="option"]').map((option) =>
                    option.textContent?.includes('Front door'),
                ),
            ).toEqual([true]),
        );
    },
};

export const NoMatches: Story = {
    args: { value: { substring: ['cellar'], regex: ['('] } },
    play: async ({ canvasElement, userEvent }) => {
        const rows = list(canvasElement);
        for (const summary of shadowAll<HTMLElement>(rows, 'summary')) {
            await userEvent.click(summary);
        }
        await expect(
            shadowAll(rows, 'details div').map((div) => div.textContent),
        ).toEqual(['No matches found', 'No matches found']);
    },
};

export const NoData: Story = {
    beforeEach: () => {
        installFakeHaDataSource();
    },
    play: async ({ canvasElement }) => {
        await expect(list(canvasElement).shadowRoot!.textContent).toContain(
            'No data from Home Assistant yet',
        );
    },
};

export const Empty: Story = {
    args: { value: {} },
};
