import nock from 'nock';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import HomeAssistantError from '../../../src/common/errors/HomeAssistantError';
import { setRED } from '../../../src/globals';
import HttpAPI from '../../../src/homeAssistant/Http';

describe('HTTP API', function () {
    const CREDS = {
        access_token: '123',
        host: 'http://homeassistant',
        rejectUnauthorizedCerts: false,
    };
    let httpApi: HttpAPI;

    beforeAll(function () {
        setRED({ _: (key: string) => key } as any);
        httpApi = new HttpAPI(CREDS);
    });

    afterEach(function () {
        nock.cleanAll();
    });

    describe('get', function () {
        it('should use the correct authentication header', async function () {
            const path = '/config';

            nock(CREDS.host)
                .matchHeader('authorization', `Bearer ${CREDS.access_token}`)
                .get(`/api${path}`)
                .reply(200, 'request successful');
            const response = await httpApi.get(path);

            expect(response).toEqual('request successful');
        });
    });

    describe('get-history', function () {
        it('should use the correct endpoint with no data', async function () {
            nock(CREDS.host).get('/api/history/period').reply(200, []);
            const response = await httpApi.getHistory();

            expect(response).toEqual([]);
        });

        it('should use the correct endpoint with an entity and timestamp', async function () {
            const data = {
                filterEntityId: 'sun.sun',
                timestamp: '2020-01-01:12:12:12',
            };

            nock(CREDS.host)
                .get(
                    `/api/history/period/${data.timestamp}?filter_entity_id=${data.filterEntityId}`,
                )
                .reply(200, []);
            const response = await httpApi.getHistory(
                data.timestamp,
                data.filterEntityId,
            );

            expect(response).toEqual([]);
        });

        it('should use the correct endpoint with endTimestamp', async function () {
            const data = {
                endTimestamp: '2020-01-01:12:12:12',
            };

            nock(CREDS.host)
                .get(`/api/history/period?end_time=${data.endTimestamp}`)
                .reply(200, []);
            const response = await httpApi.getHistory(
                null,
                null,
                data.endTimestamp,
            );

            expect(response).toEqual([]);
        });

        it('should return a sorted flatten array', async function () {
            const createEntity = (num: number) => {
                return {
                    last_updated: num,
                };
            };
            const arr = [
                [createEntity(2), createEntity(1)],
                [createEntity(5), createEntity(3), createEntity(4)],
            ];
            const expectedResponse = [
                createEntity(1),
                createEntity(2),
                createEntity(3),
                createEntity(4),
                createEntity(5),
            ];

            nock(CREDS.host).get('/api/history/period').reply(200, arr);
            const response = await httpApi.getHistory(null, null, null, true);

            expect(response).toEqual(expectedResponse);
        });
    });

    describe('renderTemplate', function () {
        it('should return a string', async function () {
            const str = 'Hello!';

            nock(CREDS.host)
                .post(`/api/template`, { template: str })
                .reply(200, str);
            const response = await httpApi.renderTemplate(str);

            expect(response).toEqual(str);
        });
    });

    describe('get-history parameters', function () {
        it('should send entity, end time and timestamp together', async function () {
            nock(CREDS.host)
                .get('/api/history/period/2020-01-01T00:00:00')
                .query({
                    filter_entity_id: 'sun.sun',
                    end_time: '2020-01-02T00:00:00',
                })
                .reply(200, []);

            await expect(
                httpApi.getHistory(
                    '2020-01-01T00:00:00',
                    'sun.sun',
                    '2020-01-02T00:00:00',
                ),
            ).resolves.toEqual([]);
        });

        it('should not send empty parameters', async function () {
            nock(CREDS.host)
                .get('/api/history/period')
                .query((q) => Object.keys(q).length === 0)
                .reply(200, []);

            await expect(httpApi.getHistory('', '', '')).resolves.toEqual([]);
        });

        it('should return an empty array when flattening nothing', async function () {
            nock(CREDS.host).get('/api/history/period').reply(200, []);

            await expect(
                httpApi.getHistory(null, null, null, true),
            ).resolves.toEqual([]);
        });

        it('should keep equal timestamps in place when flattening', async function () {
            const a = { entity_id: 'a', last_updated: 'x' };
            const b = { entity_id: 'b', last_updated: 'x' };
            nock(CREDS.host)
                .get('/api/history/period')
                .reply(200, [[a], [b]]);

            await expect(
                httpApi.getHistory(null, null, null, true),
            ).resolves.toEqual([a, b]);
        });
    });

    describe('request methods', function () {
        it('post sends the body and returns the json response', async function () {
            nock(CREDS.host)
                .post('/api/services/light/turn_on', { entity_id: 'light.a' })
                .reply(200, [{ ok: true }]);

            await expect(
                httpApi.post('services/light/turn_on', {
                    entity_id: 'light.a',
                }),
            ).resolves.toEqual([{ ok: true }]);
        });

        it('put sends the body and returns the json response', async function () {
            nock(CREDS.host)
                .put('/api/states/sensor.a', { state: '1' })
                .reply(200, { state: '1' });

            await expect(
                httpApi.put('states/sensor.a', { state: '1' }),
            ).resolves.toEqual({ state: '1' });
        });

        it('delete returns the json response', async function () {
            nock(CREDS.host)
                .delete('/api/states/sensor.a')
                .reply(200, { message: 'gone' });

            await expect(httpApi.delete('states/sensor.a')).resolves.toEqual({
                message: 'gone',
            });
        });

        it('returns an empty string for an empty json response', async function () {
            nock(CREDS.host).get('/api/empty').reply(200);

            await expect(httpApi.get('empty')).resolves.toBe('');
        });

        it('returns the raw body for a text response type', async function () {
            nock(CREDS.host).get('/api/text').reply(200, '{"a":1}');

            await expect(httpApi.get('text', {}, 'text')).resolves.toBe(
                '{"a":1}',
            );
        });

        it('sends get params as the query string', async function () {
            nock(CREDS.host)
                .get('/api/logbook')
                .query({ entity: 'sun.sun' })
                .reply(200, []);

            await expect(
                httpApi.get('logbook', { entity: 'sun.sun' }),
            ).resolves.toEqual([]);
        });
    });

    describe('request errors', function () {
        const methods = [
            ['get', 'GET', (h: HttpAPI) => h.get('x')],
            ['post', 'POST', (h: HttpAPI) => h.post('x')],
            ['put', 'PUT', (h: HttpAPI) => h.put('x')],
            ['delete', 'DELETE', (h: HttpAPI) => h.delete('x')],
        ] as const;

        describe.each(methods)('%s', function (_name, verb, call) {
            it('throws HomeAssistantError when the response has a message', async function () {
                nock(CREDS.host)
                    .intercept('/api/x', verb)
                    .reply(400, { code: 'invalid_format', message: 'Bad' });

                const err = await call(httpApi).catch((e) => e);

                expect(err).toBeInstanceOf(HomeAssistantError);
                expect(err.message).toBe('Bad');
            });

            it('rethrows the original error when the response has no message', async function () {
                nock(CREDS.host)
                    .intercept('/api/x', verb)
                    .reply(500, { error: 'boom' });

                const err = await call(httpApi).catch((e) => e);

                expect(err).not.toBeInstanceOf(HomeAssistantError);
                expect(err.response.status).toBe(500);
            });

            it('rethrows network errors', async function () {
                nock(CREDS.host)
                    .intercept('/api/x', verb)
                    .replyWithError('socket hang up');

                await expect(call(httpApi)).rejects.toThrow('socket hang up');
            });
        });

        it('does not treat a string error body as a message', async function () {
            nock(CREDS.host).get('/api/x').reply(404, 'Not Found');

            const err = await httpApi.get('x').catch((e) => e);

            expect(err).not.toBeInstanceOf(HomeAssistantError);
        });
    });
});
