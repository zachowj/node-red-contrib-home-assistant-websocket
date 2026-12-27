import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('storage startup notifications', () => {
    const values = new Map<string, string>();
    const close = vi.fn();
    const showSidebar = vi.fn();
    const trigger = vi.fn();
    const notify = vi.fn<
        (
            message: unknown,
            options: unknown,
        ) => {
            addEventListener: () => void;
            classList: { add: () => void };
            close: () => void;
        }
    >(() => ({
        addEventListener: vi.fn(),
        classList: { add: vi.fn() },
        close,
    }));
    let claimFailed: boolean;
    let alreadyClaimed: boolean;
    let data: {
        selectedStore: string;
        legacyImported: boolean;
        migrationNotificationPending: boolean;
        migrationPending: boolean;
        persistenceConfirmed: boolean;
    };

    beforeEach(() => {
        values.clear();
        notify.mockClear();
        close.mockClear();
        showSidebar.mockClear();
        trigger.mockClear();
        claimFailed = false;
        alreadyClaimed = false;
        data = {
            selectedStore: 'disk',
            legacyImported: true,
            migrationNotificationPending: true,
            migrationPending: false,
            persistenceConfirmed: true,
        };
        const element = {
            attr: vi.fn().mockReturnThis(),
            on: vi.fn().mockReturnThis(),
            append: vi.fn().mockReturnThis(),
            text: vi.fn().mockReturnThis(),
            trigger,
        };
        const jquery = Object.assign(
            vi.fn(() => element),
            {
                get: vi.fn(() => ({
                    done: (callback: (value: typeof data) => void) =>
                        callback(data),
                })),
                ajax: vi.fn(() => ({
                    done: (callback: (result: { show: boolean }) => void) => {
                        if (!claimFailed) {
                            const show =
                                data.migrationNotificationPending &&
                                !alreadyClaimed;
                            data.migrationNotificationPending = false;
                            // eslint-disable-next-line n/no-callback-literal -- not an error-first callback
                            callback({ show });
                        }
                        return {
                            fail: (onFail: () => void) => {
                                if (claimFailed) onFail();
                            },
                        };
                    },
                })),
            },
        );
        vi.stubGlobal('$', jquery);
        vi.stubGlobal('RED', {
            _: (text: string) => text,
            notify,
            sidebar: { show: showSidebar },
        });
        vi.stubGlobal('localStorage', {
            getItem: (key: string) => values.get(key) ?? null,
            setItem: (key: string, value: string) => values.set(key, value),
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    async function loadEditor() {
        vi.resetModules();
        const { setupStorageButton } =
            await import('../../../src/editor/sidebar/storage-button');
        setupStorageButton();
    }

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
    });

    it('reports a pending import as a warning, then reports completion', async () => {
        data.migrationPending = true;
        data.persistenceConfirmed = false;
        await loadEditor();
        expect(notify).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ type: 'warning' }),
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
                values.get(
                    `node-red-contrib-home-assistant-websocket.persistence-warning-dismissed.${warning}.disk`,
                ),
            ).toBe('true');
            expect(showSidebar.mock.calls).toEqual(
                opensStorage ? [['ha_sidebar']] : [],
            );
            expect(trigger.mock.calls).toEqual(opensStorage ? [['click']] : []);
        },
    );
});
