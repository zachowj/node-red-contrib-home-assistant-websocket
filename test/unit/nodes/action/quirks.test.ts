import { describe, expect, it } from 'vitest';

import { buildActionCall } from '../../../../src/nodes/action/buildActionCall';
import { withQuirks } from '../../../../src/nodes/action/editor/field-schema';

describe('a telegram_bot chat ID', () => {
    const data = (chatId: unknown, action = 'telegram_bot.leave_chat') =>
        buildActionCall({ fields: { chat_id: chatId } }, undefined, action).data
            .chat_id;

    it('is sent alone when the form lists one', () => {
        expect(data(['1'])).toBe('1');
    });

    it('stays a list with more or none, or on another action', () => {
        expect(data(['1', '2'])).toEqual(['1', '2']);
        expect(data([])).toEqual([]);
        expect(data(['1'], 'telegram_bot.send_message')).toEqual(['1']);
    });

    it('is left as written in data', () => {
        expect(
            buildActionCall(
                { data: { chat_id: ['1'] } },
                undefined,
                'telegram_bot.leave_chat',
            ).data.chat_id,
        ).toEqual(['1']);
    });
});

describe('withQuirks', () => {
    const schema = [
        {
            label: '',
            fields: [{ name: 'media', label: 'M' }],
        },
    ];

    it('marks the media fields that take a content ID alone', () => {
        expect(
            withQuirks(schema, 'jellyfin.play_media_shuffle')[0].fields[0],
        ).toMatchObject({ mediaTypeOptional: true });
        expect(withQuirks(schema, 'media_player.play_media')).toEqual(schema);
    });
});
