// @vitest-environment jsdom
import jQuery from 'jquery';
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as haServer from '../../../src/editor/haserver';

const node = { server: 'one' } as Parameters<typeof haServer.init>[0];

function change(value: string) {
    jQuery('#server').val(value).trigger('change');
}

describe('editor server selection', () => {
    let onChange: ReturnType<typeof vi.fn<(serverId: string) => void>>;

    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal('$', jQuery);
        vi.stubGlobal('RED', { _: (id: string) => id });
        document.body.innerHTML =
            '<select id="server"><option>one</option><option>two</option></select>';
        onChange = vi.fn();
        haServer.init(node, '#server', onChange);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('follows a server picked right after the editor opens', () => {
        change('two');

        expect(onChange).toHaveBeenCalledWith('two');
        expect(haServer.getSelectedServerId()).toBe('two');
    });

    it('ignores the change the editor makes while it fills the row', () => {
        change('one');

        expect(onChange).not.toHaveBeenCalled();
    });

    it('lets another follow only a server that differs', () => {
        const followed = vi.fn();
        haServer.followServer(followed);

        change('one');
        change('two');
        change('two');

        expect(followed.mock.calls).toEqual([['two']]);
    });

    it('reports every change once the editor has opened', () => {
        vi.advanceTimersByTime(500);

        change('one');

        expect(onChange).toHaveBeenCalledWith('one');
    });
});

describe('editor server requests', () => {
    let haServer: typeof import('../../../src/editor/haserver');

    const server = () => nock(window.location.origin);
    const select = () => document.getElementById('server') as HTMLSelectElement;
    const node = (serverId = 'one') =>
        ({
            server: serverId,
            _: (id: string) => id,
        }) as unknown as Parameters<typeof haServer.init>[0];

    beforeEach(async () => {
        vi.resetModules();
        nock.disableNetConnect();
        vi.stubGlobal('$', jQuery);
        vi.stubGlobal('RED', {
            _: (id: string) => id,
            nodes: {
                eachConfig: (each: (n: unknown) => boolean) => {
                    each({ id: 'x', type: 'other' });
                    each({ id: 'two', type: 'server' });
                    each({ id: 'one', type: 'server' });
                },
            },
        });
        document.body.innerHTML =
            '<select id="server"><option>one</option><option>two</option><option>_ADD_</option></select>';
        haServer = await import('../../../src/editor/haserver');
    });

    afterEach(() => {
        nock.cleanAll();
        nock.enableNetConnect();
        vi.unstubAllGlobals();
    });

    it('picks the first server for a node that has none', () => {
        haServer.init(node(''), '#server');

        expect(select().value).toBe('two');
        expect(haServer.getSelectedServerId()).toBe('two');
    });

    it('fetches with the parameters in the query string', async () => {
        haServer.init(node(), '#server');
        server()
            .get('/homeassistant/deviceActions/one?deviceId=a%20b')
            .reply(200, { success: true });

        await expect(
            haServer.fetch('deviceActions', { deviceId: 'a b' }),
        ).resolves.toEqual({ success: true });
    });

    it('rejects a fetch that fails', async () => {
        haServer.init(node(), '#server');
        server().get('/homeassistant/deviceActions/one').reply(500, {});

        await expect(haServer.fetch('deviceActions')).rejects.toBeTruthy();
    });
});
