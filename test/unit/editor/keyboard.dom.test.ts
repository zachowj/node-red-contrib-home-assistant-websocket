// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { keepTypedCharactersFromShortcuts } from '../../../src/editor/keyboard';

describe('keepTypedCharactersFromShortcuts', () => {
    const shortcut = vi.fn();

    beforeAll(() => {
        keepTypedCharactersFromShortcuts();
        window.addEventListener('keydown', shortcut);
    });

    function press(element: Element, keys: KeyboardEventInit) {
        shortcut.mockClear();
        element.dispatchEvent(
            new KeyboardEvent('keydown', {
                bubbles: true,
                composed: true,
                ...keys,
            }),
        );
        return shortcut.mock.calls.length > 0;
    }

    function inShadow(tag: string) {
        const host = document.body.appendChild(document.createElement('div'));
        return host
            .attachShadow({ mode: 'open' })
            .appendChild(document.createElement(tag));
    }

    const altGr = { ctrlKey: true, altKey: true, modifierAltGraph: true };

    it.each(['input', 'textarea'])('keeps AltGr and Alt in a %s', (tag) => {
        const input = inShadow(tag);

        expect(press(input, altGr)).toBe(false);
        expect(press(input, { altKey: true })).toBe(false);
    });

    it('passes on shortcuts', () => {
        const input = inShadow('input');

        expect(press(input, { ctrlKey: true, altKey: true })).toBe(true);
        expect(press(input, { ctrlKey: true })).toBe(true);
        expect(press(inShadow('button'), altGr)).toBe(true);
    });
});
