import { afterEach, describe, expect, it, vi } from 'vitest';

import { getRed, setRedSettings } from './red.js';

describe('getRed', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('returns undefined when RED is absent', () => {
        vi.stubGlobal('window', {});
        expect(getRed()).toBeUndefined();
    });

    it('returns undefined without a window', () => {
        expect(getRed()).toBeUndefined();
    });

    it('exposes only allowlisted members', () => {
        const fn = vi.fn();
        vi.stubGlobal('window', {
            RED: {
                settings: { context: undefined },
                events: { on: fn },
                editor: { editJSON: fn },
            },
        });
        const red = getRed();
        expect(red?.editor?.editJSON).toBe(fn);
        expect(red).not.toHaveProperty('events');
    });
});

describe('setRedSettings', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('creates RED when absent', () => {
        const win: { RED?: { settings?: unknown } } = {};
        vi.stubGlobal('window', win);
        const settings = { context: undefined };
        setRedSettings(settings);
        expect(win.RED?.settings).toBe(settings);
    });

    it('keeps the rest of an existing RED', () => {
        const events = {};
        const win = { RED: { events } as Record<string, unknown> };
        vi.stubGlobal('window', win);
        setRedSettings({});
        expect(win.RED.events).toBe(events);
        expect(win.RED.settings).toEqual({});
    });

    it('does nothing without a window', () => {
        expect(() => setRedSettings({})).not.toThrow();
    });
});
