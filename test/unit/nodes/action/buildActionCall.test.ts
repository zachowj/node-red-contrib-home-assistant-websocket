import { NodeAPI } from 'node-red';
import { beforeEach, describe, expect, it } from 'vitest';
import { mockDeep } from 'vitest-mock-extended';

import InputError from '../../../../src/common/errors/InputError';
import { setRED } from '../../../../src/globals';
import { buildActionCall } from '../../../../src/nodes/action/buildActionCall';

describe('buildActionCall', () => {
    const nodeApi = mockDeep<NodeAPI>();
    beforeEach(() => {
        nodeApi._.mockClear();
        setRED(nodeApi);
    });

    describe('media', () => {
        const service = {
            fields: { media: { required: true, selector: { media: {} } } },
        };
        const media = {
            media_content_id: 'a.mp3',
            media_content_type: 'music',
        };

        it('counts media_content_id as the required media field', () => {
            const { missingRequired } = buildActionCall(
                { payloadData: media },
                service,
            );

            expect(missingRequired).toEqual([]);
        });

        it('splits the media field when a later source sets one of its keys', () => {
            const { data } = buildActionCall(
                {
                    fields: { media: { ...media, metadata: {} } },
                    payloadData: { media_content_id: 'b.mp3' },
                },
                service,
            );

            expect(data).toEqual({
                media_content_id: 'b.mp3',
                media_content_type: 'music',
            });
        });

        it('splits only the keys the media field holds', () => {
            const { data } = buildActionCall(
                {
                    fields: { media: { media_content_id: 'a.mp3' } },
                    payloadData: { media_content_type: 'music' },
                },
                service,
            );

            expect(data).toEqual(media);
        });

        it('sends a source holding both forms as it is', () => {
            const both = { media, media_content_id: 'b.mp3' };
            const { data } = buildActionCall({ payloadData: both }, service);

            expect(data).toEqual(both);
        });

        it('lets a later media object replace earlier split keys', () => {
            const { data } = buildActionCall(
                { data: media, payloadData: { media: { ...media } } },
                service,
            );

            expect(data).toEqual({ media });
        });

        it('leaves the keys alone for an action without a media selector', () => {
            const { data } = buildActionCall({
                fields: { media },
                payloadData: { media_content_id: 'b.mp3' },
            });

            expect(data).toEqual({ media, media_content_id: 'b.mp3' });
        });
    });

    describe('data', () => {
        it('merges fields, data, global, flow then msg.payload.data, the later winning', () => {
            const { data } = buildActionCall({
                fields: {
                    a: 'field',
                    b: 'field',
                    c: 'field',
                    d: 'field',
                    e: 'field',
                },
                data: { b: 'data', c: 'data', d: 'data', e: 'data' },
                globalContext: { c: 'global', d: 'global', e: 'global' },
                flowContext: { d: 'flow', e: 'flow' },
                payloadData: { e: 'payload' },
            });

            expect(data).toEqual({
                a: 'field',
                b: 'data',
                c: 'global',
                d: 'flow',
                e: 'payload',
            });
        });

        it('treats undefined and null sources as empty', () => {
            const { data } = buildActionCall({
                fields: { a: 1 },
                data: null,
                payloadData: undefined,
            });

            expect(data).toEqual({ a: 1 });
        });

        it('ignores context that is not an object', () => {
            const { data } = buildActionCall({
                fields: { a: 1 },
                globalContext: 'text',
                flowContext: [1, 2],
            });

            expect(data).toEqual({ a: 1 });
        });

        it.each([
            ['data', { data: 'abc' }],
            ['data', { data: [1] }],
            ['msg.payload.data', { payloadData: 'abc' }],
            ['msg.payload.data', { payloadData: 5 }],
        ])('throws naming %s when it is not an object', (source, sources) => {
            expect(() => buildActionCall(sources)).toThrow(InputError);
            expect(nodeApi._).toHaveBeenCalledWith(
                'ha-action.error.invalid_data_source',
                { source },
            );
        });

        it('sends null as it is and does not deep merge', () => {
            const { data } = buildActionCall({
                fields: { color: { a: 1, b: 1 }, x: 1 },
                data: { color: { b: 2 } },
                payloadData: { x: null },
            });

            expect(data).toEqual({ color: { b: 2 }, x: null });
        });
    });

    describe('target', () => {
        it('merges the message target over the configured one and drops undefined keys', () => {
            const { target } = buildActionCall({
                configTarget: {
                    entity_id: 'light.a',
                    area_id: 'kitchen',
                    device_id: undefined,
                },
                payloadTarget: { area_id: 'hall' },
            });

            expect(target).toEqual({ entity_id: 'light.a', area_id: 'hall' });
        });

        it('is empty without targets', () => {
            expect(buildActionCall({}).target).toEqual({});
        });
    });

    // TODO: Remove in version 2.0
    describe('entity_id of an action that takes it as a field', () => {
        const service = { fields: { entity_id: {} } };

        it.each([
            ['the node', { configTarget: { entity_id: 'light.a' } }],
            ['the message', { payloadTarget: { entity_id: 'light.a' } }],
        ])('moves to the data when %s sets it as a target', (_, sources) => {
            const call = buildActionCall(sources, service);

            expect(call.data).toEqual({ entity_id: 'light.a' });
            expect(call.target).toEqual({});
            expect(call.movedEntityIdToData).toBe(true);
        });

        it('keeps the target when the data already has an entity_id', () => {
            const call = buildActionCall(
                {
                    configTarget: { entity_id: 'light.a' },
                    fields: { entity_id: 'light.b' },
                },
                service,
            );

            expect(call.data).toEqual({ entity_id: 'light.b' });
            expect(call.target).toEqual({ entity_id: 'light.a' });
            expect(call.movedEntityIdToData).toBe(false);
        });

        it.each([
            ['a list', { entity_id: ['light.a'] }, service],
            [
                'an action without the field',
                { entity_id: 'light.a' },
                { fields: {} },
            ],
            ['an unknown action', { entity_id: 'light.a' }, undefined],
        ])('leaves the target alone for %s', (_, configTarget, definition) => {
            const call = buildActionCall({ configTarget }, definition);

            expect(call.data).toEqual({});
            expect(call.target).toEqual(configTarget);
            expect(call.movedEntityIdToData).toBe(false);
        });
    });

    describe('missing required fields', () => {
        const service = {
            fields: {
                brightness: { required: true },
                advanced: { fields: { transition: { required: true } } },
                color: {},
            },
        };

        it('lists required fields, section fields included, absent from data and target', () => {
            expect(
                buildActionCall({ fields: { color: 1 } }, service)
                    .missingRequired,
            ).toEqual(['brightness', 'transition']);
        });

        it('counts data from any source and fields the target supplies as present', () => {
            const call = buildActionCall(
                {
                    fields: { brightness: 1 },
                    payloadData: { transition: 2 },
                },
                service,
            );
            expect(call.missingRequired).toEqual([]);

            expect(
                buildActionCall(
                    { configTarget: { device_id: 'd' } },
                    { fields: { device_id: { required: true } } },
                ).missingRequired,
            ).toEqual([]);
        });

        it('counts a moved entity_id as present', () => {
            expect(
                buildActionCall(
                    { configTarget: { entity_id: 'light.a' } },
                    { fields: { entity_id: { required: true } } },
                ).missingRequired,
            ).toEqual([]);
        });

        it('is empty when the action is unknown', () => {
            expect(buildActionCall({}).missingRequired).toEqual([]);
        });
    });
});
