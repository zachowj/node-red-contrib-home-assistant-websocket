// @vitest-environment jsdom
import jQuery from 'jquery';
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
    adminGet,
    adminGetText,
    adminPost,
    AdminRequestError,
} from '../../../src/editor/node-red/requests';

const server = () => nock(window.location.origin);

const failureOf = (request: Promise<unknown>) =>
    request.then(
        () => expect.unreachable('the request did not fail'),
        (error: unknown) => error as AdminRequestError,
    );

beforeEach(() => {
    vi.stubGlobal('$', jQuery);
    nock.disableNetConnect();
});

afterEach(() => {
    nock.cleanAll();
    nock.enableNetConnect();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('adminGet', () => {
    it('resolves with the JSON the server sends', async () => {
        server().get('/homeassistant/storage').reply(200, { ready: true });

        await expect(adminGet('homeassistant/storage')).resolves.toEqual({
            ready: true,
        });
    });

    it('sends the parameters in the query string', async () => {
        server()
            .get('/homeassistant/icons/server1?cat=a%20b&update=true')
            .reply(200, {});

        await expect(
            adminGet('homeassistant/icons/server1', {
                cat: 'a b',
                update: true,
            }),
        ).resolves.toEqual({});
    });

    it('goes through the setup Node-RED gives every jQuery request', async () => {
        const beforeSend = vi.fn((_xhr: unknown, { url }: { url?: string }) => {
            expect(url).toBe('homeassistant/storage');
        });
        jQuery.ajaxSetup({ beforeSend });
        server().get('/homeassistant/storage').reply(200, {});

        try {
            await adminGet('homeassistant/storage');
        } finally {
            // ajaxSetup can't unset an option
            delete (jQuery as any).ajaxSettings.beforeSend;
        }

        expect(beforeSend).toHaveBeenCalledTimes(1);
    });

    it('rejects with the HTTP status', async () => {
        server().get('/homeassistant/entities/server1').reply(503, {});

        const error = await failureOf(
            adminGet('homeassistant/entities/server1'),
        );

        expect(error).toBeInstanceOf(AdminRequestError);
        expect(error).toMatchObject({ status: 503, textStatus: 'error' });
    });

    it('rejects with status 0 when there is no response', async () => {
        server().get('/homeassistant/storage').replyWithError('offline');
        // jsdom reports the network error on the console
        vi.spyOn(console, 'error').mockImplementation(() => {});

        const error = await failureOf(adminGet('homeassistant/storage'));

        expect(error).toMatchObject({ status: 0, message: 'error' });
    });

    it('rejects an answer that is not JSON', async () => {
        server().get('/homeassistant/storage').reply(200, '<h1>Log in</h1>');

        const error = await failureOf(adminGet('homeassistant/storage'));

        expect(error).toMatchObject({
            status: 200,
            textStatus: 'parsererror',
        });
    });
});

describe('adminGetText', () => {
    it('resolves with the text as it is sent', async () => {
        server()
            .get('/homeassistant/diagnostics')
            .reply(200, '{"a": 1}', { 'Content-Type': 'text/html' });

        await expect(adminGetText('homeassistant/diagnostics')).resolves.toBe(
            '{"a": 1}',
        );
    });

    it('rejects with the HTTP status', async () => {
        server().get('/homeassistant/diagnostics').reply(401);

        const error = await failureOf(
            adminGetText('homeassistant/diagnostics'),
        );

        expect(error).toMatchObject({ status: 401 });
    });
});

describe('adminPost', () => {
    it('sends the body as JSON and resolves with the answer', async () => {
        server()
            .post('/homeassistant/storage', { store: 'disk' })
            .matchHeader('content-type', /^application\/json/)
            .reply(200, { ready: true });

        await expect(
            adminPost('homeassistant/storage', { store: 'disk' }),
        ).resolves.toEqual({ ready: true });
    });

    it('can send no body', async () => {
        server()
            .post(
                '/homeassistant/storage/migration-notification',
                (body) => !body,
            )
            .reply(200, { show: true });

        await expect(
            adminPost('homeassistant/storage/migration-notification'),
        ).resolves.toEqual({ show: true });
    });

    it('rejects with the HTTP status', async () => {
        server().post('/homeassistant/issues/hidden').reply(500, {});

        const error = await failureOf(
            adminPost('homeassistant/issues/hidden', { issue: 'node1' }),
        );

        expect(error).toMatchObject({ status: 500 });
    });
});
