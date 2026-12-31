import './HaIssueList.js';

import type { Meta, StoryObj } from '@storybook/web-components-vite';
import { html } from 'lit';
import { expect, fn, waitFor } from 'storybook/test';

import { host, shadow, shadowAll } from '../../test-helpers/play.js';
import { ISSUES, LABELS, NOTICE } from '../../test-helpers/sidebar-samples.js';
import type { IssueListItem } from './HaIssueList.js';

interface Args {
    items: IssueListItem[];
    onEdit: (detail: { id: string }) => void;
    onFind: (detail: { id: string }) => void;
    onToggle: (detail: { id: string; type: string; hide: boolean }) => void;
    onDismiss: (detail: { id: string; notice: string }) => void;
}

const names = (canvasElement: HTMLElement) =>
    shadowAll(host(canvasElement, 'ha-ws-issue-list'), '.name').map((el) =>
        el.textContent?.trim(),
    );

const meta: Meta<Args> = {
    title: 'Home Assistant/HaIssueList',
    tags: ['autodocs'],
    component: 'ha-ws-issue-list',
    args: { onEdit: fn(), onFind: fn(), onToggle: fn(), onDismiss: fn() },
    render: (args) => html`
        <ha-ws-issue-list
            style="width: 300px"
            .items=${args.items}
            .labels=${LABELS.issueList}
            @issue-edit=${(e: CustomEvent) => args.onEdit(e.detail)}
            @issue-find=${(e: CustomEvent) => args.onFind(e.detail)}
            @issue-toggle=${(e: CustomEvent) => args.onToggle(e.detail)}
            @issue-dismiss=${(e: CustomEvent) => args.onDismiss(e.detail)}
        ></ha-ws-issue-list>
    `,
};

export default meta;
type Story = StoryObj<Args>;

export const Default: Story = {
    args: { items: [ISSUES[0]] },
    play: async ({ canvasElement, userEvent, args }) => {
        const el = host(canvasElement, 'ha-ws-issue-list');
        const [find, edit, hide] = shadowAll(el, 'button');
        await userEvent.click(edit);
        await expect(args.onEdit).toHaveBeenLastCalledWith({ id: 'action' });
        await userEvent.click(find);
        await expect(args.onFind).toHaveBeenLastCalledWith({ id: 'action' });
        await userEvent.click(hide);
        await expect(args.onToggle).toHaveBeenLastCalledWith({
            id: 'action',
            type: 'entityId',
            hide: true,
        });
    },
};

/** Two flows and a config node, under their headings */
export const Grouped: Story = {
    args: {
        items: [
            { ...ISSUES[0], flow: { id: 'f1', name: 'Lights' } },
            { ...ISSUES[1], flow: { id: 'f2', name: 'Doors' } },
            { ...NOTICE, flow: { id: '', name: 'Global' } },
        ],
    },
    play: async ({ canvasElement }) => {
        const el = host(canvasElement, 'ha-ws-issue-list');
        await expect(
            shadowAll(el, 'h3').map((heading) => heading.textContent),
        ).toEqual(['Lights', 'Global']);
        await expect(shadow(el, '.header h2')).toHaveTextContent('Issues');
        await expect(shadow(el, '.header input')).not.toBeChecked();
    },
};

export const AllIssuesHidden: Story = {
    args: { items: ISSUES },
    play: async ({ canvasElement, userEvent, args }) => {
        const el = host(canvasElement, 'ha-ws-issue-list');
        await userEvent.click(shadow(el, 'input'));
        await waitFor(() => expect(names(canvasElement)).toHaveLength(2));
        await userEvent.click(shadow(el, 'li.hidden .group button'));
        await expect(args.onToggle).toHaveBeenLastCalledWith({
            id: 'tag',
            type: 'tagId',
            hide: false,
        });

        await userEvent.click(shadow(el, 'input'));
        await waitFor(() =>
            expect(names(canvasElement)).toEqual(['Turn on the lamp']),
        );
    },
};

export const MissingNode: Story = {
    args: { items: ISSUES.map((item) => ({ ...item, missing: true })) },
    play: async ({ canvasElement, userEvent, args }) => {
        const el = host(canvasElement, 'ha-ws-issue-list');
        const [find, edit, hide] = shadowAll(el, 'button');
        await expect(edit).toBeDisabled();
        await expect(find).toBeDisabled();
        await userEvent.click(hide);
        await expect(args.onToggle).toHaveBeenLastCalledWith({
            id: 'action',
            type: 'entityId',
            hide: true,
        });
    },
};

export const UpgradeNotices: Story = {
    args: {
        items: [NOTICE, { ...ISSUES[1], notices: NOTICE.notices }],
    },
    play: async ({ canvasElement, userEvent, args }) => {
        const el = host(canvasElement, 'ha-ws-issue-list');
        await userEvent.click(shadow(el, '.notice button'));
        await expect(args.onDismiss).toHaveBeenLastCalledWith({
            id: 'events',
            notice: 'client-events',
        });
    },
};

export const Empty: Story = {
    args: { items: [] },
    play: async ({ canvasElement }) => {
        const el = host(canvasElement, 'ha-ws-issue-list');
        await expect(shadow(el, 'h2')).toHaveTextContent('Issues');
        await expect(shadow(el, 'p').textContent).toBe('No issues found');
    },
};

export const ManyRows: Story = {
    args: {
        items: Array.from({ length: 60 }, (_, i) => ({
            ...ISSUES[i % 2],
            id: String(i),
            name:
                i % 5
                    ? `Node ${i}`
                    : `Node ${i} with a name that is much too long for the sidebar`,
        })),
    },
};
