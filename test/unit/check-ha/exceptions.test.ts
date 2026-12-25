import { describe, expect, it } from 'vitest';

import { applyExceptions } from '../../../scripts/check-ha/exceptions';

const known = {
    layer: 'selector' as const,
    action: 'media_player.play_media',
    field: 'media',
    message: "'entity_id'",
    reason: 'the action takes it',
};
const refused = {
    layer: 'selector' as const,
    action: 'media_player.play_media',
    field: 'media',
    data: { media: {} },
    status: 'rejected' as const,
    message: "required key not provided at 'entity_id'",
};

describe('applyExceptions', () => {
    it('turns a listed rejection into a known difference', () => {
        const { results } = applyExceptions([refused], [known]);

        expect(results).toEqual([
            {
                ...refused,
                status: 'excepted',
                reason: 'the action takes it',
            },
        ]);
    });

    it.each([
        ['layer', { layer: 'service' as const }],
        ['action', { action: 'jellyfin.play_media_shuffle' }],
        ['field', { field: 'enqueue' }],
        ['refusal', { message: 'expected str' }],
    ])('leaves a rejection with another %s', (_, other) => {
        const result = { ...refused, ...other };

        expect(applyExceptions([result], [known]).results).toEqual([result]);
    });
});

describe('stale exceptions', () => {
    const accepted = {
        layer: 'selector' as const,
        action: 'media_player.play_media',
        field: 'media',
        data: { media: {} },
        status: 'accepted' as const,
    };

    it('reports an entry that no longer fails', () => {
        expect(applyExceptions([accepted], [known]).stale).toEqual([known]);
    });

    it('keeps an entry that still fails', () => {
        expect(applyExceptions([refused], [known]).stale).toEqual([]);
    });

    it('reports an entry whose refusal changed', () => {
        const other = { ...refused, message: 'expected dict' };

        expect(applyExceptions([other], [known]).stale).toEqual([known]);
    });

    it('reports an entry whose field the action no longer has', () => {
        const other = { ...accepted, field: 'enqueue' };

        expect(applyExceptions([other], [known]).stale).toEqual([known]);
    });

    it.each([
        ['layer did not run', { layer: 'service' as const }],
        ['action did not run', { action: 'light.turn_on' }],
    ])('says nothing when its %s', (_, other) => {
        const result = { ...accepted, ...other };

        expect(applyExceptions([result], [known]).stale).toEqual([]);
    });

    it('says nothing when its field was not checked', () => {
        const skipped = {
            layer: 'selector' as const,
            action: 'media_player.play_media',
            field: 'media',
            status: 'skipped' as const,
            reason: 'jsonata-only' as const,
        };

        expect(
            applyExceptions(
                [{ ...accepted, field: 'enqueue' }, skipped],
                [known],
            ).stale,
        ).toEqual([]);
    });
});

describe('an entry whose refusal hides the rest of the call', () => {
    const hiding = {
        layer: 'service' as const,
        action: 'xiaomi_aqara.play_ringtone',
        message: 'Unknown gateway sid',
        hidesRest: true,
        reason: 'no gateway',
    };
    const calls = [undefined, 'ringtone_vol'].map((field) => ({
        layer: 'service' as const,
        action: 'xiaomi_aqara.play_ringtone',
        ...(field && { field }),
        data: {},
        status: 'rejected' as const,
        message: "Unknown gateway sid @ data['gw_mac']",
    }));

    it('excuses the required-only call and leaves the others unchecked', () => {
        const { results, stale } = applyExceptions(calls, [hiding]);

        expect(results).toMatchObject([
            { status: 'excepted' },
            {
                status: 'skipped',
                reason: 'behind-known-refusal',
                field: 'ringtone_vol',
            },
        ]);
        expect(stale).toEqual([]);
    });

    it('still fails an optional call refused for another reason', () => {
        const other = { ...calls[1], message: 'expected int' };

        expect(applyExceptions([other], [hiding]).results).toEqual([other]);
    });

    it('is stale once the required-only call is not refused', () => {
        const accepted = { ...calls[0], status: 'accepted' as const };

        expect(applyExceptions([accepted], [hiding]).stale).toEqual([hiding]);
    });
});

describe('an entry pinned to the value sent', () => {
    const pinned = {
        ...known,
        field: 'sound',
        message: 'value must be one of',
        sent: { sound: 'doorbell' },
    };
    const call = (sound: unknown) => ({
        ...refused,
        field: 'sound',
        data: { sound },
        message: 'value must be one of [..]',
    });

    it('covers that value', () => {
        expect(
            applyExceptions([call('doorbell')], [pinned]).results,
        ).toMatchObject([{ status: 'excepted' }]);
    });

    it('does not excuse another wrong value', () => {
        const other = call({ ha_check_wrong: true });

        expect(applyExceptions([other], [pinned]).results).toEqual([other]);
    });
});

describe('an entry for a variant of a value', () => {
    const idOnly = {
        ...known,
        layer: 'service' as const,
        variant: 'id-only' as const,
    };
    const call = { ...refused, layer: 'service' as const };

    it('covers that variant only', () => {
        const calls = [call, { ...call, variant: 'id-only' as const }];

        expect(applyExceptions(calls, [idOnly]).results).toMatchObject([
            { status: 'rejected' },
            { status: 'excepted' },
        ]);
    });
});
