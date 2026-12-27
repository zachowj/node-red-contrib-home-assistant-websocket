// @vitest-environment jsdom
import jQuery from 'jquery';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { initSidebar } from '../../../src/editor/sidebar';

const panel = document.createElement('div');
const refresh = vi.fn();
vi.mock('../../../src/editor/sidebar/panel', () => ({
    createPanel: () => ({ panel, refresh }),
}));
// They look up their buttons on the page
const setUp = vi.hoisted(() => vi.fn());
vi.mock('../../../src/editor/sidebar/storage-button', () => ({
    setupStorageButton: () =>
        setUp(document.getElementById('home-assistant-storage-button')),
}));
vi.mock('../../../src/editor/sidebar/diagnostics-button', () => ({
    setupDiagnosticButton: () =>
        setUp(document.getElementById('home-assistant-diagnostics-button')),
}));

const addTab = vi.fn((options: any) => {
    // As Node-RED does
    options.toolbar.hide().appendTo(document.body);
});

beforeEach(() => {
    vi.stubGlobal('$', jQuery);
    vi.stubGlobal('RED', { events: { off: vi.fn() }, sidebar: { addTab } });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

it('adds its tab once, with its buttons in the toolbar', () => {
    initSidebar();

    expect((globalThis as any).RED.events.off).toHaveBeenCalledWith(
        'runtime-state',
        initSidebar,
    );
    expect(addTab).toHaveBeenCalledOnce();
    const [options] = addTab.mock.calls[0];
    expect(options).toMatchObject({
        id: 'ha_sidebar',
        label: 'Home Assistant',
        content: panel,
        iconClass: 'fa fa-home',
        disableOnEdit: true,
    });
    expect(setUp.mock.calls).toEqual([
        [expect.any(HTMLAnchorElement)],
        [expect.any(HTMLAnchorElement)],
    ]);

    expect(refresh).not.toHaveBeenCalled();
    options.onchange();
    expect(refresh).toHaveBeenCalledOnce();
});
