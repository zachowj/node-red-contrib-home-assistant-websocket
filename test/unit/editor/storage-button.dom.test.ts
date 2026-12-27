// @vitest-environment jsdom
import type { HaStorageDialog } from '@ha-websocket/editor-components/components/HaDialog/HaStorageDialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { adminGet, adminPost } from '../../../src/editor/node-red/requests';

vi.mock('../../../src/editor/node-red/requests', () => ({
    adminGet: vi.fn(),
    adminPost: vi.fn(),
}));

const STORAGE = 'homeassistant/storage';
const CLAIM = 'homeassistant/storage/migration-notification';

const close = vi.fn();
const showSidebar = vi.fn();
const notify = vi.fn<
    (message: unknown, options?: unknown) => HTMLElement & { close: () => void }
>(() => Object.assign(document.createElement('div'), { close }));
let data: ReturnType<typeof storeInfo>;

const storeInfo = () => ({
    stores: ['memory', 'disk'],
    selectedStore: 'disk',
    defaultStore: 'memory',
    ready: true,
    failed: false,
    legacyImported: true,
    migrationNotificationPending: true,
    migrationPending: false,
    persistenceConfirmed: true,
    persistentStores: ['disk'],
    acknowledgedStores: [] as string[],
    confirmableStores: [] as string[],
});

/** Lets the requests' handlers run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

async function loadEditor() {
    vi.resetModules();
    const { setupStorageButton } =
        await import('../../../src/editor/sidebar/storage-button');
    setupStorageButton();
    await settle();
}

const openDialogs = () =>
    [...document.querySelectorAll('ha-ws-storage-dialog')].filter(
        (dialog) => dialog.open,
    );

beforeEach(() => {
    // jsdom has the element but not its methods
    Object.assign(HTMLDialogElement.prototype, {
        showModal(this: HTMLDialogElement) {
            this.open = true;
        },
        close(this: HTMLDialogElement) {
            this.open = false;
            this.dispatchEvent(new Event('close'));
        },
    });
    data = storeInfo();
    vi.mocked(adminGet).mockImplementation(async () => ({ ...data }));
    vi.stubGlobal('RED', {
        _: (text: string) => text,
        notify,
        sidebar: { show: showSidebar },
    });
    document.body.innerHTML =
        '<a id="home-assistant-storage-button" href="#"></a>';
});

afterEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
});

describe('storage startup notifications', () => {
    let claimFailed: boolean;
    let alreadyClaimed: boolean;

    beforeEach(() => {
        claimFailed = false;
        alreadyClaimed = false;
        vi.mocked(adminPost).mockImplementation(async (path) => {
            if (claimFailed || path !== CLAIM) throw new Error('refused');
            const show = data.migrationNotificationPending && !alreadyClaimed;
            data.migrationNotificationPending = false;
            return { show };
        });
    });

    it('notifies once across editor reloads after the server claims the import', async () => {
        await loadEditor();
        await loadEditor();
        expect(notify).toHaveBeenCalledExactlyOnceWith(
            expect.stringContaining('migration_completed'),
            'success',
        );

        data.migrationNotificationPending = true;
        await loadEditor();
        expect(notify).toHaveBeenCalledTimes(2);
    });

    it('shows the persistence warning even after reporting a completed import', async () => {
        await loadEditor();
        data.persistenceConfirmed = false;
        data.selectedStore = 'memory';
        await loadEditor();

        expect(notify).toHaveBeenCalledTimes(2);
        expect(notify).toHaveBeenLastCalledWith(
            expect.anything(),
            expect.objectContaining({ type: 'warning' }),
        );
        expect([...notify.mock.results[1].value.classList]).toContain(
            'ha-notification-wrap-buttons',
        );
    });

    it('reports a pending import as a warning, then reports completion', async () => {
        data.migrationPending = true;
        data.persistenceConfirmed = false;
        await loadEditor();
        expect(notify).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ type: 'warning' }),
        );
        const message = notify.mock.calls[0][0] as HTMLElement;
        expect(message.querySelector('strong')?.textContent).toContain(
            'migration_pending_title',
        );
        expect(message.querySelector('p')?.textContent).toMatch(
            /migration_pending$/,
        );

        data.migrationPending = false;
        data.persistenceConfirmed = true;
        await loadEditor();
        expect(notify).toHaveBeenLastCalledWith(
            expect.stringContaining('migration_completed'),
            'success',
        );
    });

    it('reports an error if the server cannot acknowledge the notice', async () => {
        claimFailed = true;
        await loadEditor();
        expect(notify).toHaveBeenCalledWith(
            expect.stringContaining('migration_notification_failed'),
            'error',
        );
        expect(data.migrationNotificationPending).toBe(true);
    });

    it('does not notify if another editor already claimed the notice', async () => {
        alreadyClaimed = true;
        await loadEditor();
        expect(notify).not.toHaveBeenCalled();
    });

    it('says nothing when the stores cannot be read', async () => {
        // An unhandled rejection would fail the run
        vi.mocked(adminGet).mockRejectedValue(new Error('refused'));
        await loadEditor();
        expect(notify).not.toHaveBeenCalled();
    });

    it.each([
        ['choose storage', 'migration_pending', 0, true],
        ['ignore for now', 'migration_pending', 2, false],
        ['choose storage', 'persistence_warning', 0, true],
        ['ignore for now', 'persistence_warning', 2, false],
    ])(
        'closes the %s notification and remembers dismissal for %s',
        async (_label, warning, index, opensStorage) => {
            data.persistenceConfirmed = false;
            data.migrationPending = warning === 'migration_pending';
            await loadEditor();

            const options = notify.mock.calls[0][1] as {
                buttons: { click: () => void }[];
            };
            options.buttons[index].click();

            expect(close).toHaveBeenCalledOnce();
            expect(
                localStorage.getItem(
                    `node-red-contrib-home-assistant-websocket.persistence-warning-dismissed.${warning}.disk`,
                ),
            ).toBe('true');
            expect(showSidebar.mock.calls).toEqual(
                opensStorage ? [['ha_sidebar']] : [],
            );
            expect(openDialogs()).toHaveLength(opensStorage ? 1 : 0);

            // Not again for this store
            await loadEditor();
            expect(notify).toHaveBeenCalledOnce();
        },
    );

    it('remembers a dismissal by a click on the notification', async () => {
        data.persistenceConfirmed = false;
        await loadEditor();
        notify.mock.results[0].value.click();
        await loadEditor();
        expect(notify).toHaveBeenCalledOnce();
    });

    it('opens the setup guide and keeps the notification', async () => {
        const open = vi.spyOn(window, 'open').mockReturnValue(null);
        data.persistenceConfirmed = false;
        await loadEditor();
        const { buttons } = notify.mock.calls[0][1] as {
            buttons: { click: () => void }[];
        };
        buttons[1].click();
        expect(open).toHaveBeenCalledWith(
            expect.stringContaining('#context-storage'),
            '_blank',
            'noopener,noreferrer',
        );
        expect(close).not.toHaveBeenCalled();
    });
});

describe('storage dialog', () => {
    let answer: { resolve: (info: object) => void; reject: () => void };

    beforeEach(async () => {
        data.migrationNotificationPending = false;
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        vi.mocked(adminPost).mockImplementation(
            () =>
                new Promise((resolve, reject) => {
                    answer = {
                        resolve: resolve as (info: object) => void,
                        reject: () => reject(new Error('refused')),
                    };
                }),
        );
        await loadEditor();
    });

    async function openStorage(): Promise<HaStorageDialog> {
        document.getElementById('home-assistant-storage-button')!.click();
        await settle();
        const [dialog] = openDialogs();
        return dialog;
    }

    const save = (dialog: HaStorageDialog, store = 'memory') =>
        dialog.dispatchEvent(
            new CustomEvent('save-store', {
                detail: { store, persistentAcknowledged: false },
            }),
        );

    const text = (key: string) => expect.stringMatching(`\\.${key}$`);

    it.each([
        [{}, ''],
        [{ failed: true }, text('failed')],
        [{ ready: false }, text('waiting')],
    ])('shows the stores and how they are: %o', async (changes, status) => {
        Object.assign(data, changes);
        const dialog = await openStorage();
        expect(dialog.stores).toEqual(data);
        expect(dialog.status).toEqual(status);
    });

    it('says when the stores cannot be read', async () => {
        vi.mocked(adminGet).mockRejectedValue(new Error('refused'));
        const dialog = await openStorage();
        expect(dialog.stores).toBeUndefined();
        expect(dialog.status).toEqual(text('failed_fetch'));
    });

    it.each([
        [{}, 'saved'],
        [{ ready: false }, 'waiting'],
        [{ failed: true }, 'failed'],
    ])('saves, closes and tells the result: %o', async (changes, message) => {
        const dialog = await openStorage();
        save(dialog);
        expect(adminPost).toHaveBeenCalledExactlyOnceWith(STORAGE, {
            store: 'memory',
            persistentAcknowledged: false,
        });
        expect(dialog.saving).toBe(true);
        answer.resolve({ ...data, ...changes });
        await settle();
        expect(dialog.isConnected).toBe(false);
        expect(notify.mock.calls).toEqual([[text(message)]]);
    });

    it('copies data to another store only when the user agrees', async () => {
        vi.mocked(window.confirm).mockReturnValue(false);
        const dialog = await openStorage();
        save(dialog, 'memory');
        expect(adminPost).not.toHaveBeenCalled();
        expect(dialog.open).toBe(true);

        // The same store has nothing to copy
        save(dialog, 'disk');
        expect(window.confirm).toHaveBeenCalledOnce();
        expect(adminPost).toHaveBeenCalledOnce();
    });

    it('shows a failed save in the open dialog', async () => {
        const dialog = await openStorage();
        save(dialog);
        answer.reject();
        await settle();
        expect(dialog.open).toBe(true);
        expect(dialog.saving).toBe(false);
        expect(dialog.status).toEqual(text('failed_save'));
        expect(notify).not.toHaveBeenCalled();
    });

    it('notifies of a save that fails after the dialog closed', async () => {
        const dialog = await openStorage();
        save(dialog);
        dialog.open = false;
        await settle();
        answer.reject();
        await settle();
        expect(notify.mock.calls).toEqual([[text('failed_save'), 'error']]);
    });

    it('holds a notification back while another dialog covers it', async () => {
        const first = await openStorage();
        save(first);
        first.open = false;
        await settle();
        const second = await openStorage();
        answer.reject();
        await settle();
        expect(notify).not.toHaveBeenCalled();

        second.open = false;
        await settle();
        expect(notify.mock.calls).toEqual([[text('failed_save'), 'error']]);
    });
});
