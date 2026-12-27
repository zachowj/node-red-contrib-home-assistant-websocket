import './HaIssueBadge.js';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

afterEach(() => {
    document.body.innerHTML = '';
});

async function mount(count?: number) {
    const el = document.createElement('ha-ws-issue-badge');
    el.label = 'Nodes with issues';
    if (count !== undefined) el.count = count;
    document.body.append(el);
    await el.updateComplete;
    const button = () => el.shadowRoot!.querySelector('button')!;
    const shown = () => el.getBoundingClientRect().width > 0;
    return { el, button, shown };
}

describe('ha-ws-issue-badge', () => {
    it('shows the count and names it', async () => {
        const { el, button, shown } = await mount(2);
        expect(shown()).toBe(true);
        expect(button().textContent!.trim()).toBe('2');
        expect(button().title).toBe('Nodes with issues');
        expect(button().ariaLabel).toBe('Nodes with issues (2)');

        el.count = 12;
        await el.updateComplete;
        expect(button().textContent!.trim()).toBe('12');
    });

    it('is hidden while the count is 0', async () => {
        const { el, shown } = await mount();
        expect(shown()).toBe(false);
        el.count = 1;
        await el.updateComplete;
        expect(shown()).toBe(true);
        el.count = 0;
        await el.updateComplete;
        expect(shown()).toBe(false);
    });

    it('fires issues-open when pressed', async () => {
        const { button } = await mount(2);
        const heard = vi.fn();
        document.body.addEventListener('issues-open', heard);
        await userEvent.click(button());
        expect(heard).toHaveBeenCalledTimes(1);
        button().focus();
        await userEvent.keyboard('{Enter}');
        expect(heard).toHaveBeenCalledTimes(2);
        document.body.removeEventListener('issues-open', heard);
    });
});
