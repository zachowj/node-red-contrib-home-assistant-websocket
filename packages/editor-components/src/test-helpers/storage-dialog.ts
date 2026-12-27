import type { StorageDialogLabels } from '../components/HaDialog/HaStorageDialog.js';
import type { ContextStores } from '../utils/context-stores.js';

export const STORAGE_LABELS: StorageDialogLabels = {
    store: 'Store',
    default: 'default',
    unavailable: 'unavailable',
    generalWarning: 'Some nodes save data. Choose a persistent store.',
    resetsWarning: 'The data in this store resets on restart.',
    persistentWarning: 'This store keeps its data.',
    confirmPersistence: 'I confirm this store persists data.',
    confirmPersistenceHelp: 'Only confirm this if it does.',
    docs: 'Context storage setup',
    save: 'Save',
    cancel: 'Cancel',
};

export const contextStores = (
    changes: Partial<ContextStores> = {},
): ContextStores => ({
    stores: ['memory', 'file', 'redis'],
    selectedStore: 'memory',
    defaultStore: 'memory',
    persistentStores: ['file'],
    confirmableStores: ['redis'],
    acknowledgedStores: [],
    ...changes,
});
