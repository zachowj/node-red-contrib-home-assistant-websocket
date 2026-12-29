// @vitest-environment jsdom
import jQuery from 'jquery';
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('editor tags', () => {
    let haTags: typeof import('../../../src/editor/haTags');
    let changes: typeof import('../../../src/editor/data').changes;
    let notify: ReturnType<typeof vi.fn>;
    let changed: ReturnType<typeof vi.fn>;

    const server = () => nock(window.location.origin);

    beforeEach(async () => {
        vi.resetModules();
        nock.disableNetConnect();
        notify = vi.fn();
        changed = vi.fn();
        vi.stubGlobal('$', jQuery);
        vi.stubGlobal('RED', { _: (id: string) => id, notify });
        haTags = await import('../../../src/editor/haTags');
        ({ changes } = await import('../../../src/editor/data'));
        changes.addEventListener('tags/one', changed);
    });

    afterEach(() => {
        vi.useRealTimers();
        nock.cleanAll();
        nock.enableNetConnect();
        vi.unstubAllGlobals();
    });

    async function load(update?: boolean, tags = [{ id: 'a' }]) {
        server()
            .get('/homeassistant/tags/one')
            .query(update ? { update: 'true' } : {})
            .reply(200, tags);
        await haTags.loadTags('one', update);
    }

    it('holds the answer and says so', async () => {
        expect(haTags.getTags('one')).toBeUndefined();

        await load();

        expect(haTags.getTags('one')).toEqual([{ id: 'a' }]);
        expect(changed).toHaveBeenCalled();
    });

    it('drops what it held when it loads again', async () => {
        await load();
        server().get('/homeassistant/tags/one').reply(500, {});

        const loading = haTags.loadTags('one');
        expect(haTags.getTags('one')).toBeUndefined();
        await loading;
    });

    it('asks to refresh with update=true, keeping the old tags meanwhile', async () => {
        await load();
        server()
            .get('/homeassistant/tags/one?update=true')
            .reply(200, [{ id: 'b' }]);

        const loading = haTags.loadTags('one', true);
        expect(haTags.getTags('one')).toEqual([{ id: 'a' }]);
        await loading;

        expect(haTags.getTags('one')).toEqual([{ id: 'b' }]);
    });

    it('keeps the tags, and says nothing, when a refresh fails', async () => {
        await load();
        server().get('/homeassistant/tags/one?update=true').reply(503, {});

        await haTags.loadTags('one', true);

        expect(haTags.getTags('one')).toEqual([{ id: 'a' }]);
        expect(notify).not.toHaveBeenCalled();
    });

    it('asks for nothing while a server is being added', async () => {
        // an unexpected request would be refused and reported by nock
        const unexpected = vi.fn();
        nock.emitter.on('no match', unexpected);

        await haTags.loadTags('_ADD_');
        nock.emitter.off('no match', unexpected);

        expect(unexpected).not.toHaveBeenCalled();
    });

    it('says the server is not deployed on a 503, at most once per 2 seconds', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        const ask = async () => {
            server().get('/homeassistant/tags/one').reply(503, {});
            await haTags.loadTags('one');
        };

        await ask();
        await ask();
        expect(notify).toHaveBeenCalledTimes(1);
        expect(notify).toHaveBeenCalledWith(
            'node-red-contrib-home-assistant-websocket/all:config-server.error.server_deploy',
        );

        vi.advanceTimersByTime(2000);
        await ask();

        expect(notify).toHaveBeenCalledTimes(2);
    });

    it('says nothing about other failures', async () => {
        server().get('/homeassistant/tags/one').reply(500, {});

        await haTags.loadTags('one');

        expect(notify).not.toHaveBeenCalled();
    });
});
