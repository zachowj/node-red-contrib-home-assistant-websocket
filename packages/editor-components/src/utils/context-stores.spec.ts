import { describe, expect, it } from 'vitest';

import { type ContextStores, storeState } from './context-stores.js';

const stores: ContextStores = {
    stores: ['memory', 'file', 'redis', 'mongo'],
    selectedStore: 'memory',
    defaultStore: 'memory',
    persistentStores: ['file'],
    confirmableStores: ['redis', 'mongo'],
    acknowledgedStores: ['mongo'],
};

describe('storeState', () => {
    it('warns that a store resets, with nothing to confirm', () => {
        expect(storeState(stores, 'memory')).toEqual({
            warning: 'resets',
            showConfirmation: false,
            confirmed: false,
        });
    });

    it('says that a persistent store keeps the data', () => {
        expect(storeState(stores, 'file')).toEqual({
            warning: 'persistent',
            showConfirmation: false,
            confirmed: false,
        });
    });

    it('lets the user confirm a custom store', () => {
        expect(storeState(stores, 'redis')).toEqual({
            warning: 'resets',
            showConfirmation: true,
            confirmed: false,
        });
        expect(storeState(stores, 'redis', true)).toEqual({
            warning: 'persistent',
            showConfirmation: true,
            confirmed: true,
        });
    });

    it('starts confirmed for an acknowledged store, until unchecked', () => {
        expect(storeState(stores, 'mongo')).toEqual({
            warning: 'persistent',
            showConfirmation: true,
            confirmed: true,
        });
        expect(storeState(stores, 'mongo', false)).toEqual({
            warning: 'resets',
            showConfirmation: true,
            confirmed: false,
        });
    });

    it('trusts an acknowledged store that can no longer be confirmed', () => {
        expect(
            storeState({ ...stores, confirmableStores: [] }, 'mongo'),
        ).toEqual({
            warning: 'persistent',
            showConfirmation: false,
            confirmed: true,
        });
    });

    it('gives the general warning for an unavailable store, with nothing to confirm', () => {
        expect(
            storeState(
                { ...stores, acknowledgedStores: ['gone'] },
                'gone',
                true,
            ),
        ).toEqual({
            warning: 'general',
            showConfirmation: false,
            confirmed: false,
        });
    });

    it('gives the general warning while the stores are unknown', () => {
        expect(storeState(undefined, '')).toEqual({
            warning: 'general',
            showConfirmation: false,
            confirmed: false,
        });
    });
});
