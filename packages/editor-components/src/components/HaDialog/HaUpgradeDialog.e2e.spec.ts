import './HaUpgradeDialog.js';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import {
    UPGRADE_LABELS,
    upgradeGroups,
} from '../../test-helpers/upgrade-dialog.js';
import type { HaDialog } from './HaDialog.js';

afterEach(() => {
    document.body.innerHTML = '';
});

async function mount(groups = upgradeGroups()) {
    const el = document.createElement('ha-ws-upgrade-dialog');
    el.heading = 'Update nodes';
    el.labels = UPGRADE_LABELS;
    el.groups = groups;
    el.open = true;
    const onUpgrade = vi.fn();
    const onReveal = vi.fn();
    el.addEventListener('upgrade-nodes', onUpgrade);
    el.addEventListener('reveal-node', (e) =>
        onReveal((e as CustomEvent).detail),
    );
    document.body.append(el);
    await el.updateComplete;
    const root = el.shadowRoot!;
    const dialog = root.querySelector<HaDialog>('ha-ws-dialog')!;
    await dialog.updateComplete;
    const button = (label: string) =>
        [...dialog.shadowRoot!.querySelectorAll('button')].find(
            (b) => b.textContent!.trim() === label,
        )!;
    return { el, root, dialog, button, onUpgrade, onReveal };
}

const textOf = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

describe('ha-ws-upgrade-dialog', () => {
    it('lists the nodes under the heading of their group', async () => {
        const { root } = await mount();
        expect(
            [...root.querySelectorAll('.list h3, .list li')].map(textOf),
        ).toEqual([
            'Kitchen',
            'Turn on the lamp action',
            'Temperature entity → sensor',
            'Configuration nodes',
            'Lamp switch ha-entity-config',
        ]);
    });

    it('explains what it does, a paragraph per line', async () => {
        const { root } = await mount();
        expect(
            [...root.querySelectorAll('p, ha-ws-alert')].map(textOf),
        ).toEqual([
            'This updates all nodes.',
            'Nodes with yellow labels need to be updated.',
            'Attention: Back up your flows first.',
        ]);
    });

    it('marks only the nodes that have a notice', async () => {
        const [first, ...rest] = upgradeGroups();
        const [marked, ...others] = first.nodes;
        const { root } = await mount([
            {
                ...first,
                nodes: [{ ...marked, notice: 'may differ' }, ...others],
            },
            ...rest,
        ]);
        expect([...root.querySelectorAll('.notice')].map(textOf)).toEqual([
            'may differ',
        ]);
    });

    it('shows no texts until it has its labels', async () => {
        const { el, root, button } = await mount();
        el.labels = undefined;
        await el.updateComplete;
        expect(root.querySelectorAll('p, ha-ws-alert')).toHaveLength(1);
        await expect.poll(() => button('Update Nodes')).toBeUndefined();
    });

    it('lists the nodes on locked flows apart, still to be revealed', async () => {
        const { el, root, onReveal } = await mount();
        expect(root.querySelector('.locked')).toBeNull();

        el.lockedGroups = [
            {
                heading: 'Garage',
                nodes: [
                    {
                        id: 'door',
                        label: 'Door',
                        typeLabel: 'action',
                        flowId: 'garage',
                    },
                ],
            },
        ];
        await el.updateComplete;
        const section = root.querySelector('.locked')!;
        expect([...section.querySelectorAll('p, h3, li')].map(textOf)).toEqual([
            UPGRADE_LABELS.locked,
            'Garage',
            'Door action',
        ]);
        expect(section.querySelector('svg')).not.toBeNull();

        await userEvent.click(section.querySelector('button')!);
        expect(onReveal.mock.calls).toEqual([[{ id: 'door' }]]);
    });

    it('shows names as text', async () => {
        const name = '<img src=x onerror=alert(1)>';
        const { root } = await mount([
            {
                heading: name,
                nodes: [{ id: 'a', label: name, typeLabel: name, flowId: 'f' }],
            },
        ]);
        expect(root.querySelector('img')).toBeNull();
        expect(textOf(root.querySelector('h3')!)).toBe(name);
        expect(textOf(root.querySelector('li')!)).toBe(`${name} ${name}`);
    });

    it('starts on the first button, with a long list at its top', async () => {
        const { root, dialog, button } = await mount([
            {
                heading: 'Flow',
                nodes: Array.from({ length: 40 }, (_, i) => ({
                    id: `${i}`,
                    label: `Node ${i}`,
                    typeLabel: 'action',
                    flowId: 'flow',
                })),
            },
        ]);
        expect(dialog.shadowRoot!.activeElement).toBe(button('Update Nodes'));
        const list = root.querySelector('.list')!;
        expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
        expect(list.scrollTop).toBe(0);
    });

    it('asks to upgrade, and leaves closing to the owner', async () => {
        const { el, button, onUpgrade } = await mount();
        await userEvent.click(button('Update Nodes'));
        expect(onUpgrade).toHaveBeenCalledOnce();
        expect(el.open).toBe(true);
    });

    it('asks to reveal a node on a flow, but not a config node', async () => {
        const { root, onReveal, onUpgrade } = await mount();
        const rows = [...root.querySelectorAll('li')];
        await userEvent.click(rows[1].querySelector('button')!);
        expect(onReveal.mock.calls).toEqual([[{ id: 'temperature' }]]);
        expect(rows[2].querySelector('button')).toBeNull();
        expect(onUpgrade).not.toHaveBeenCalled();
    });

    it.each([
        ['Cancel', (cancel: HTMLElement) => userEvent.click(cancel)],
        ['Escape', () => userEvent.keyboard('{Escape}')],
    ])('closes with %s', async (_, close) => {
        const { el, button, onUpgrade } = await mount();
        await close(button('Cancel'));
        await expect.poll(() => el.open).toBe(false);
        expect(onUpgrade).not.toHaveBeenCalled();
    });
});
