/*
 * Actions whose description in Home Assistant doesn't say what they take. Each
 * is found by checking the form against Home Assistant. Plain TypeScript with no
 * runtime imports, so both tsconfigs can compile it.
 */

export interface ActionQuirk {
    /** Described as taking a list, but the action takes one value. */
    singleValue?: readonly string[];
    /** Media fields that take a content ID without its content type. */
    mediaTypeOptional?: readonly string[];
    /** Entity fields described as taking one, but the action takes a list. */
    entityList?: readonly string[];
}

// a `text` selector with `multiple`; the action's schema wants one chat ID
const ONE_CHAT: ActionQuirk = { singleValue: ['chat_id'] };

export const ACTION_QUIRKS: Readonly<Record<string, ActionQuirk>> = {
    'telegram_bot.delete_message': ONE_CHAT,
    'telegram_bot.edit_caption': ONE_CHAT,
    'telegram_bot.edit_message': ONE_CHAT,
    'telegram_bot.edit_message_media': ONE_CHAT,
    'telegram_bot.edit_replymarkup': ONE_CHAT,
    'telegram_bot.leave_chat': ONE_CHAT,
    'telegram_bot.set_message_reaction': ONE_CHAT,
    // tts/services.py takes `comp_entity_ids`
    'tts.speak': { entityList: ['media_player_entity_id'] },
    // jellyfin/services.py fills the type in
    'jellyfin.play_media_shuffle': { mediaTypeOptional: ['media'] },
    // the schema of the sound takes anything
    'lametric.chart': { mediaTypeOptional: ['sound_url'] },
    'lametric.message': { mediaTypeOptional: ['sound_url'] },
};
