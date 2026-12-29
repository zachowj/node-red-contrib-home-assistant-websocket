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
    let notify: ReturnType<typeof vi.fn>;

    const server = () => nock(window.location.origin);
    const answered = () => vi.waitFor(() => expect(nock.isDone()).toBe(true));
    /** Lets the response reach the caller once nock has sent it. */
    const settle = async () => {
        await answered();
        await new Promise((resolve) => setImmediate(resolve));
        await new Promise((resolve) => setImmediate(resolve));
    };
    const select = () => document.getElementById('server') as HTMLSelectElement;
    const node = (serverId = 'one') =>
        ({
            server: serverId,
            _: (id: string) => id,
        }) as unknown as Parameters<typeof haServer.init>[0];

    beforeEach(async () => {
        vi.resetModules();
        nock.disableNetConnect();
        notify = vi.fn();
        vi.stubGlobal('$', jQuery);
        vi.stubGlobal('RED', {
            _: (id: string) => id,
            notify,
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
        vi.useRealTimers();
        nock.cleanAll();
        nock.enableNetConnect();
        vi.unstubAllGlobals();
    });

    it('picks the first server for a node that has none', () => {
        haServer.init(node(''), '#server');

        expect(select().value).toBe('two');
        expect(haServer.getSelectedServerId()).toBe('two');
    });

    it('lists items for the selected server, and again when another is picked', async () => {
        const callback = vi.fn();
        haServer.init(node(''), '#server');
        server().get('/homeassistant/tags/two').reply(200, ['a']);
        haServer.autocomplete('tags', callback);
        await settle();
        expect(callback).toHaveBeenLastCalledWith(['a']);

        server().get('/homeassistant/tags/one').reply(200, ['b']);
        jQuery('#server').val('one').trigger('change');
        await settle();

        expect(callback).toHaveBeenLastCalledWith(['b']);
    });

    it('asks for nothing while a server is being added', () => {
        const callback = vi.fn();
        haServer.init(node(''), '#server');
        haServer.autocomplete('tags', callback);
        nock.cleanAll();

        // An unexpected request would be refused and reported by nock
        const unexpected = vi.fn();
        nock.emitter.on('no match', unexpected);
        jQuery('#server').val('_ADD_').trigger('change');
        nock.emitter.off('no match', unexpected);

        expect(unexpected).not.toHaveBeenCalled();
    });

    it('says the server is not deployed on a 503, at most once per 2 seconds', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        haServer.init(node(), '#server');
        const ask = async () => {
            server().get('/homeassistant/tags/one').reply(503, {});
            haServer.autocomplete('tags', vi.fn());
            await settle();
        };

        await ask();
        await ask();
        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify).toHaveBeenCalledWith(
            'config-server.error.server_deploy',
        );

        vi.advanceTimersByTime(2000);
        await ask();

        expect(notify).toHaveBeenCalledTimes(2);
    });

    it('says nothing about other failures', async () => {
        haServer.init(node(), '#server');
        server().get('/homeassistant/tags/one').reply(500, {});

        haServer.autocomplete('tags', vi.fn());
        await settle();

        expect(notify).not.toHaveBeenCalled();
    });

    it('asks to refresh a list with update=true', async () => {
        const callback = vi.fn();
        haServer.init(node(), '#server');
        server().get('/homeassistant/tags/one?update=true').reply(200, ['a']);

        haServer.getJSON(callback, 'tags', { params: { update: true } });
        await settle();

        expect(callback).toHaveBeenCalledWith(['a']);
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
