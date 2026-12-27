import './HaAccordion.js';

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import {
    accordionDetails as details,
    accordionSummary as summary,
} from '../../test-helpers/accordion.js';
import type { HaWsAccordion, HaWsAccordionItem } from './HaAccordion.js';

async function mount(markup: string): Promise<HaWsAccordion> {
    const accordion = document.createElement(
        'ha-ws-accordion',
    ) as HaWsAccordion;
    accordion.innerHTML = markup;
    document.body.append(accordion);

    await Promise.resolve();
    await accordion.updateComplete;
    for (const item of accordion.querySelectorAll<HaWsAccordionItem>(
        'ha-ws-accordion-item',
    )) {
        await item.updateComplete;
    }

    return accordion;
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('ha-ws-accordion', () => {
    it('keeps one panel open and does not collapse the active panel', async () => {
        const accordion = await mount(`
            <ha-ws-accordion-item label="Connection" open>
                <p>Connection settings</p>
            </ha-ws-accordion-item>
            <ha-ws-accordion-item label="Config">
                <p>Config settings</p>
            </ha-ws-accordion-item>
        `);
        const [connection, config] =
            accordion.querySelectorAll<HaWsAccordionItem>(
                'ha-ws-accordion-item',
            );

        expect(details(connection).open).toBe(true);
        expect(details(config).open).toBe(false);

        await userEvent.click(summary(config));
        expect(details(connection).open).toBe(false);
        expect(details(config).open).toBe(true);

        await userEvent.click(summary(config));
        await expect.poll(() => details(config).open).toBe(true);
    });

    it('opens the first item when none is marked open', async () => {
        const accordion = await mount(`
            <ha-ws-accordion-item label="Connection"></ha-ws-accordion-item>
            <ha-ws-accordion-item label="Config"></ha-ws-accordion-item>
        `);
        const [connection, config] =
            accordion.querySelectorAll<HaWsAccordionItem>(
                'ha-ws-accordion-item',
            );

        expect(details(connection).open).toBe(true);
        expect(details(config).open).toBe(false);
    });

    it('keeps only the first marked item open when several are marked', async () => {
        const accordion = await mount(`
            <ha-ws-accordion-item label="Connection" open></ha-ws-accordion-item>
            <ha-ws-accordion-item label="Config" open></ha-ws-accordion-item>
        `);
        const [connection, config] =
            accordion.querySelectorAll<HaWsAccordionItem>(
                'ha-ws-accordion-item',
            );

        expect(details(connection).open).toBe(true);
        expect(details(config).open).toBe(false);
    });

    it('handles navigation keys with a single item', async () => {
        const accordion = await mount(`
            <ha-ws-accordion-item label="Connection"></ha-ws-accordion-item>
        `);
        const [connection] = accordion.querySelectorAll<HaWsAccordionItem>(
            'ha-ws-accordion-item',
        );
        const header = summary(connection);
        header.focus();

        for (const key of [
            'ArrowUp',
            'ArrowLeft',
            'ArrowDown',
            'ArrowRight',
            'Home',
            'End',
        ]) {
            const event = new KeyboardEvent('keydown', {
                key,
                bubbles: true,
                cancelable: true,
                composed: true,
            });
            header.dispatchEvent(event);
            expect(event.defaultPrevented).toBe(true);
        }

        expect(connection.shadowRoot?.activeElement).toBe(header);
        expect(details(connection).open).toBe(true);
    });

    it('supports jQuery UI keyboard navigation and a roving tab stop', async () => {
        const accordion = await mount(`
            <ha-ws-accordion-item label="Connection" open></ha-ws-accordion-item>
            <ha-ws-accordion-item label="Config"></ha-ws-accordion-item>
            <ha-ws-accordion-item label="UI"></ha-ws-accordion-item>
        `);
        const [connection, config, ui] =
            accordion.querySelectorAll<HaWsAccordionItem>(
                'ha-ws-accordion-item',
            );
        const focusedElement = (): Element | null => {
            let active = document.activeElement;
            while (active?.shadowRoot?.activeElement) {
                active = active.shadowRoot.activeElement;
            }
            return active;
        };

        expect(summary(connection).tabIndex).toBe(0);
        expect(summary(config).tabIndex).toBe(-1);
        expect(summary(ui).tabIndex).toBe(-1);

        summary(connection).focus();
        await userEvent.keyboard('{ArrowUp}');
        await expect.poll(focusedElement).toBe(summary(ui));
        expect(details(connection).open).toBe(true);

        await userEvent.keyboard('{ArrowDown}');
        await expect.poll(focusedElement).toBe(summary(connection));
        await userEvent.keyboard('{ArrowRight}');
        await expect.poll(focusedElement).toBe(summary(config));
        expect(details(connection).open).toBe(true);

        await userEvent.keyboard('{Enter}');
        await expect.poll(() => details(config).open).toBe(true);
        expect(details(connection).open).toBe(false);

        await userEvent.keyboard('{Space}');
        await expect.poll(() => details(config).open).toBe(true);

        await userEvent.keyboard('{End}');
        await expect.poll(focusedElement).toBe(summary(ui));
        await userEvent.keyboard('{Home}');
        await expect.poll(focusedElement).toBe(summary(connection));
    });

    describe('with `multiple`', () => {
        async function mountMultiple() {
            const accordion = await mount(`
                <ha-ws-accordion-item label="Server"></ha-ws-accordion-item>
                <ha-ws-accordion-item label="Entity"></ha-ws-accordion-item>
                <ha-ws-accordion-item label="Issues"></ha-ws-accordion-item>
            `);
            return [
                ...accordion.querySelectorAll<HaWsAccordionItem>(
                    'ha-ws-accordion-item',
                ),
            ];
        }

        const openStates = (items: HaWsAccordionItem[]) =>
            items.map((item) => details(item).open);

        async function mount(markup: string) {
            const accordion = document.createElement('ha-ws-accordion');
            accordion.multiple = true;
            accordion.innerHTML = markup;
            document.body.append(accordion);
            await accordion.updateComplete;
            return accordion;
        }

        it('starts closed, and opens and closes each item by itself', async () => {
            const items = await mountMultiple();
            expect(openStates(items)).toEqual([false, false, false]);

            await userEvent.click(summary(items[0]));
            await userEvent.click(summary(items[2]));
            await expect
                .poll(() => openStates(items))
                .toEqual([true, false, true]);

            await userEvent.click(summary(items[0]));
            await userEvent.click(summary(items[2]));
            await expect
                .poll(() => openStates(items))
                .toEqual([false, false, false]);
        });

        it('has every header in the tab order, and works from the keyboard', async () => {
            const items = await mountMultiple();
            expect(items.map((item) => summary(item).tabIndex)).toEqual([
                0, 0, 0,
            ]);

            summary(items[0]).focus();
            await userEvent.keyboard('{Enter}{ArrowDown}{Space}');
            await expect
                .poll(() => openStates(items))
                .toEqual([true, true, false]);
            await userEvent.keyboard('{Enter}');
            await expect
                .poll(() => openStates(items))
                .toEqual([true, false, false]);
        });

        it('keeps the open items when one is added', async () => {
            const items = await mountMultiple();
            items[1].open = true;
            const added = document.createElement('ha-ws-accordion-item');
            items[2].after(added);
            await expect.poll(() => summary(added).tabIndex).toBe(0);
            expect(openStates([...items, added])).toEqual([
                false,
                true,
                false,
                false,
            ]);
        });
    });
});
