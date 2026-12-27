/** What the server tells about the context stores that nodes save data in. */
export interface ContextStores {
    stores: string[];
    /** The store in use. It may be missing from `stores`. */
    selectedStore: string;
    defaultStore: string;
    /** Stores known to keep their data across restarts */
    persistentStores: string[];
    /** Stores that only the user can say this of */
    confirmableStores: string[];
    /** Stores that the user said it of */
    acknowledgedStores: string[];
}

export interface StoreState {
    /** `general` when nothing is known about the store */
    warning: 'general' | 'persistent' | 'resets';
    showConfirmation: boolean;
    confirmed: boolean;
}

/**
 * Which warning and which confirmation checkbox go with a store. `checked` is
 * what the user made of the checkbox, `undefined` when they left it alone.
 */
export function storeState(
    stores: ContextStores | undefined,
    store: string,
    checked?: boolean,
): StoreState {
    if (!stores?.stores.includes(store)) {
        return {
            warning: 'general',
            showConfirmation: true,
            confirmed: checked ?? false,
        };
    }
    const showConfirmation = stores.confirmableStores.includes(store);
    const acknowledged = stores.acknowledgedStores.includes(store);
    const confirmed = showConfirmation
        ? (checked ?? acknowledged)
        : acknowledged;
    return {
        warning:
            confirmed || stores.persistentStores.includes(store)
                ? 'persistent'
                : 'resets',
        showConfirmation,
        confirmed,
    };
}
