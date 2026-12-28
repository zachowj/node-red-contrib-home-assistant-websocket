// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import clipboard from './clipboard.js';

/** What the fallback left on the clipboard. */
let copied: string[];

beforeEach(() => {
    copied = [];
    // jsdom has none. A browser's fires `copy`, and takes the text a listener sets
    document.execCommand = vi.fn(() => {
        const data = new Map<string, string>();
        const event = new Event('copy', { cancelable: true });
        Object.assign(event, {
            clipboardData: {
                setData: (type: string, value: string) => data.set(type, value),
            },
        });
        document.dispatchEvent(event);
        if (event.defaultPrevented) copied.push(data.get('text/plain')!);
        return true;
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
});

describe('clipboard', () => {
    it('writes with the clipboard API', () => {
        const writeText = vi.fn(async () => {});
        vi.stubGlobal('navigator', { clipboard: { writeText } });

        clipboard('text');

        expect(writeText).toHaveBeenCalledWith('text');
        expect(copied).toStrictEqual([]);
    });

    // as over plain HTTP on another host
    it('copies without the clipboard API', () => {
        vi.stubGlobal('navigator', {});

        clipboard('text');

        expect(copied).toStrictEqual(['text']);
    });

    it('copies when the clipboard API refuses', async () => {
        const writeText = vi.fn(async () => {
            throw new Error('NotAllowedError');
        });
        vi.stubGlobal('navigator', { clipboard: { writeText } });

        clipboard('text');

        await vi.waitFor(() => expect(copied).toStrictEqual(['text']));
    });

    // In a browser an element added to the body of a page with a modal dialog
    // can't be focused or selected
    it('copies from a dialog without moving focus or adding elements', () => {
        vi.stubGlobal('navigator', {});
        document.body.innerHTML = '<dialog open><button>Copy</button></dialog>';
        const button = document.querySelector('button')!;
        button.focus();
        const append = vi.spyOn(document.body, 'appendChild');

        clipboard('text');

        expect(copied).toStrictEqual(['text']);
        expect(append).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(button);
    });

    it('says it copied', async () => {
        vi.stubGlobal('navigator', {
            clipboard: { writeText: async () => {} },
        });
        await expect(clipboard('text')).resolves.toBe(true);

        vi.stubGlobal('navigator', {});
        await expect(clipboard('text')).resolves.toBe(true);
    });

    it.each([
        ['says no', () => false],
        [
            'throws',
            () => {
                throw new Error('SecurityError');
            },
        ],
    ])('says it failed when the fallback %s', async (_, execCommand) => {
        vi.stubGlobal('navigator', {});
        document.execCommand = vi.fn(execCommand);

        await expect(clipboard('text')).resolves.toBe(false);
    });

    it('leaves later copies alone', () => {
        vi.stubGlobal('navigator', {});
        clipboard('text');

        document.execCommand('copy');

        expect(copied).toStrictEqual(['text']);
    });
});
