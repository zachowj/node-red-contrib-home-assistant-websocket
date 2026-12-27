import '../../styles/nrwc-variables.css';
import './HaDialog.js';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { DialogButton, HaDialog } from './HaDialog.js';

const BUTTONS: DialogButton[] = [
    { action: 'save', label: 'Save', primary: true },
    { action: 'cancel', label: 'Cancel' },
];

/** Where Node-RED listens for its shortcuts */
const onWindowKey = vi.fn();
let opener: HTMLButtonElement;

beforeEach(() => {
    opener = document.createElement('button');
    opener.textContent = 'Open';
    document.body.append(opener);
    opener.focus();
    window.addEventListener('keydown', onWindowKey);
    window.addEventListener('keyup', onWindowKey);
});

afterEach(() => {
    window.removeEventListener('keydown', onWindowKey);
    window.removeEventListener('keyup', onWindowKey);
    onWindowKey.mockClear();
    document.body.innerHTML = '';
});

async function mount(
    content = '<input aria-label="First" /><input aria-label="Second" />',
    buttons = BUTTONS,
) {
    const el = document.createElement('ha-ws-dialog');
    el.heading = 'Settings';
    el.buttons = buttons;
    el.innerHTML = content;
    const actions: string[] = [];
    const onClose = vi.fn();
    el.addEventListener('dialog-action', (e) =>
        actions.push((e as CustomEvent).detail.action),
    );
    el.addEventListener('dialog-close', onClose);
    document.body.append(el);
    el.open = true;
    await el.updateComplete;
    return { el, actions, onClose };
}

const dialogOf = (el: HaDialog) => el.shadowRoot!.querySelector('dialog')!;

const button = (el: HaDialog, label: string) =>
    [...el.shadowRoot!.querySelectorAll('button')].find(
        (b) => b.textContent!.trim() === label,
    )!;

describe('ha-ws-dialog', () => {
    it('stays closed until it is opened', async () => {
        const el = document.createElement('ha-ws-dialog');
        document.body.append(el);
        await el.updateComplete;
        expect(dialogOf(el).open).toBe(false);
    });

    it('is modal, named by its heading, with its content and buttons', async () => {
        const { el } = await mount();
        expect(dialogOf(el).matches(':modal')).toBe(true);
        const title = el.shadowRoot!.getElementById(
            dialogOf(el).getAttribute('aria-labelledby')!,
        )!;
        expect(title.textContent).toBe('Settings');
        expect(el.querySelector('input')!.offsetHeight).toBeGreaterThan(0);
        expect(
            [...el.shadowRoot!.querySelectorAll('button')].map((b) =>
                b.textContent!.trim(),
            ),
        ).toEqual(['Save', 'Cancel']);
    });

    it('tells which button was pressed and stays open', async () => {
        const { el, actions, onClose } = await mount();
        await userEvent.click(button(el, 'Save'));
        expect(actions).toEqual(['save']);
        expect(dialogOf(el).open).toBe(true);
        expect(onClose).not.toHaveBeenCalled();
    });

    it('disables a button', async () => {
        const { el, actions } = await mount(undefined, [
            { ...BUTTONS[0], disabled: true },
            BUTTONS[1],
        ]);
        expect(button(el, 'Save').disabled).toBe(true);
        button(el, 'Save').click();
        expect(actions).toEqual([]);
    });

    it('keeps the focus on a button that changes while others go', async () => {
        const { el } = await mount();
        button(el, 'Cancel').focus();
        el.buttons = [{ action: 'cancel', label: 'Close' }];
        await el.updateComplete;
        expect(el.shadowRoot!.activeElement).toBe(button(el, 'Close'));
    });

    it.each([
        ['Escape', () => userEvent.keyboard('{Escape}')],
        [
            'its owner',
            async (el: HaDialog) => {
                el.open = false;
                await el.updateComplete;
            },
        ],
    ])('closed by %s, returns the focus and says so once', async (_, close) => {
        const { el, onClose } = await mount();
        await close(el);
        await expect.poll(() => onClose.mock.calls.length).toBe(1);
        expect(el.open).toBe(false);
        expect(dialogOf(el).open).toBe(false);
        expect(document.activeElement).toBe(opener);
    });

    it('can be opened again', async () => {
        const { el, onClose } = await mount();
        await userEvent.keyboard('{Escape}');
        await expect.poll(() => onClose.mock.calls.length).toBe(1);
        el.open = true;
        await el.updateComplete;
        expect(dialogOf(el).open).toBe(true);
    });

    it('starts on the button given the focus', async () => {
        const { el } = await mount('<a href="#">A link</a>', [
            BUTTONS[0],
            { ...BUTTONS[1], initialFocus: true },
        ]);
        expect(el.shadowRoot!.activeElement).toBe(button(el, 'Cancel'));
    });

    it('starts on the content marked for it', async () => {
        await mount('<input /><input id="second" autofocus />');
        expect(document.activeElement!.id).toBe('second');
    });

    describe.each([
        ['its content', (el: HaDialog) => el.querySelector('input')!.focus()],
        ['a button', (el: HaDialog) => button(el, 'Save').focus()],
        [
            'nothing, as what had it was hidden',
            async (el: HaDialog) => {
                const input = el.querySelector('input')!;
                input.focus();
                input.style.display = 'none';
                input.blur();
                await expect
                    .poll(() => document.activeElement)
                    .toBe(document.body);
            },
        ],
        [
            'nothing, as its button was disabled',
            async (el: HaDialog) => {
                button(el, 'Save').focus();
                el.buttons = BUTTONS.map((b) => ({ ...b, disabled: true }));
                await el.updateComplete;
            },
        ],
    ])('with the focus on %s', (_name, focus) => {
        it('keeps keys from the page', async () => {
            const { el } = await mount();
            await focus(el);
            await userEvent.keyboard('{Control>}i{/Control}a{Delete}');
            expect(onWindowKey).not.toHaveBeenCalled();
        });

        it('closes on Escape', async () => {
            const { el } = await mount();
            await focus(el);
            await userEvent.keyboard('{Escape}');
            await expect.poll(() => el.open).toBe(false);
        });
    });

    it.each([
        ['closed', (el: HaDialog) => (el.open = false)],
        ['removed', (el: HaDialog) => el.remove()],
    ])('lets keys through once %s', async (_, end) => {
        const { el } = await mount();
        end(el);
        await el.updateComplete;
        opener.blur();
        await userEvent.keyboard('a');
        expect(onWindowKey).toHaveBeenCalled();
    });

    it('scrolls content that is higher than the page', async () => {
        const { el } = await mount('<div style="height: 5000px"></div>');
        const box = dialogOf(el).getBoundingClientRect();
        expect(box.top).toBeGreaterThanOrEqual(0);
        expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
        expect(
            button(el, 'Save').getBoundingClientRect().bottom,
        ).toBeLessThanOrEqual(box.bottom);
    });
});
