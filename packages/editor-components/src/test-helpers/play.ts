/**
 * Helpers for Storybook `play` functions. Every component renders into a shadow root,
 * which Testing Library queries (`canvas.getByRole`) and `userEvent.clear()` don't handle.
 * Not part of the library bundle: excluded in tsconfig.json.
 */
import type { StoryObj } from '@storybook/web-components-vite';
import { expect, waitFor } from 'storybook/test';

export type UserEvent = Parameters<
    NonNullable<StoryObj['play']>
>[0]['userEvent'];

/** The nth element matching `selector` in the story's canvas; throws when missing. */
export function host<T extends Element>(
    canvasElement: HTMLElement,
    selector: string,
    index = 0,
): T {
    const el = canvasElement.querySelectorAll<T>(selector)[index];
    if (!el) throw new Error(`no ${selector} at index ${index} in the story`);
    return el;
}

/** Query inside a host's shadow root; throws when the element is missing. */
export function shadow<T extends Element>(el: Element, selector: string): T {
    const found = el.shadowRoot?.querySelector<T>(selector);
    if (!found)
        throw new Error(
            `${el.localName} has no "${selector}" in its shadow root`,
        );
    return found;
}

/** All matches inside a host's shadow root. */
export function shadowAll<T extends Element>(
    el: Element,
    selector: string,
): T[] {
    return [...(el.shadowRoot?.querySelectorAll<T>(selector) ?? [])];
}

/** The button whose trimmed text is `text`; throws when there is none. */
export function buttonNamed(
    buttons: Iterable<HTMLButtonElement>,
    text: string,
): HTMLButtonElement {
    const found = [...buttons].find((b) => b.textContent?.trim() === text);
    if (!found) throw new Error(`no "${text}" button`);
    return found;
}

/**
 * Replace an input's text by typing over a full selection. `userEvent.clear()` can't be used
 * inside a shadow root: it checks `document.activeElement`, which is the host element.
 */
export async function retype(
    userEvent: UserEvent,
    input: HTMLInputElement,
    text: string,
) {
    await userEvent.type(input, text, {
        initialSelectionStart: 0,
        initialSelectionEnd: input.value.length,
    });
}

/** An ha-ws-select. */
export type SelectLike = HTMLElement & {
    value: string;
    opened: boolean;
};

/** The button that shows an ha-ws-select's value and opens its list. */
export const selectButton = (select: SelectLike) =>
    shadow<HTMLButtonElement>(select, 'button');

/** Open an ha-ws-select and click the option with this value. */
export async function pick(
    userEvent: UserEvent,
    select: SelectLike,
    value: string,
) {
    // An open or closing Vaadin overlay elsewhere (a combo box dropdown) blocks pointer
    // events on the rest of the page; wait until the button accepts a click.
    await waitFor(() =>
        expect(getComputedStyle(selectButton(select)).pointerEvents).not.toBe(
            'none',
        ),
    );
    await userEvent.click(selectButton(select));
    // the virtualized list renders its rows over the following frames
    const option = await waitFor(() =>
        shadow<HTMLElement>(
            select,
            `[role="option"][data-value="${CSS.escape(value)}"]`,
        ),
    );
    await userEvent.click(option);
    await waitFor(() => expect(select.opened).toBe(false));
}
