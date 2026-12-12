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

/** A vaadin-select (or a subclass such as ha-ws-select or ha-ws-select-arrow). */
export type VaadinSelectLike = HTMLElement & {
    value: string;
    opened: boolean;
    focusElement: HTMLElement;
};

/**
 * Open a vaadin-select by clicking its value button (clicking the host does nothing), then
 * click the option with this value. Options live in the select's light DOM: `vaadin-item`s
 * from a custom renderer, or `vaadin-select-item`s from `.items`.
 */
export async function pick(
    userEvent: UserEvent,
    select: VaadinSelectLike,
    value: string,
) {
    // An open or closing overlay elsewhere (combo box dropdown, another select) blocks pointer
    // events on the rest of the page; wait until the value button accepts a click.
    await waitFor(() =>
        expect(getComputedStyle(select.focusElement).pointerEvents).not.toBe(
            'none',
        ),
    );
    await userEvent.click(select.focusElement);
    await waitFor(() => expect(select.opened).toBe(true));
    const option = [
        ...select.querySelectorAll<HTMLElement & { value?: string }>(
            'vaadin-item, vaadin-select-item',
        ),
    ].find((o) => (o.getAttribute('value') ?? o.value) === value);
    if (!option)
        throw new Error(
            `${select.localName} has no option with value "${value}"`,
        );
    await userEvent.click(option);
    await waitFor(() => expect(select.opened).toBe(false));
}
