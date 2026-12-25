import { isDeepStrictEqual } from 'node:util';

import type { Variant } from './plan-call';
import type { Layer, Result } from './result';

/** A rejection that is no fault of the values the form sends. */
export interface Exception {
    layer: Layer;
    action: string;
    /** As in the result, which has none for the service layer's required-only call. */
    field?: string;
    /** As in the result. */
    variant?: Variant;
    /** Part of Home Assistant's refusal, so another one still fails. */
    message: string;
    /**
     * Values the refused call has to hold, so that the same words about another
     * value still fail.
     */
    sent?: Record<string, unknown>;
    /**
     * The refusal of the required-only call comes before Home Assistant looks
     * at anything else, so the optional fields' calls that get it are reported
     * as not checked.
     */
    hidesRest?: boolean;
    reason: string;
}

/** Read in the source of 2026.12.3 and called on a running instance of it. */
export const EXCEPTIONS: readonly Exception[] = [
    {
        layer: 'selector',
        action: 'media_player.play_media',
        field: 'media',
        message: "required key not provided at 'entity_id'",
        reason: "The selector has no `accept`, so it wants an `entity_id`; the action's schema splits `media` into its id and type and takes it without one.",
    },
    {
        layer: 'selector',
        action: 'jellyfin.play_media_shuffle',
        field: 'media',
        message: "required key not provided at 'entity_id'",
        reason: 'As `media_player.play_media`: `_promote_media_fields` in jellyfin/services.py splits `media` before the schema.',
    },
    {
        layer: 'selector',
        action: 'recorder.get_statistics',
        field: 'statistic_ids',
        sent: { statistic_ids: 'recorder.ha_check_fake' },
        message: 'Value should be a list',
        reason: "The action's schema has `EnsureList`, so it takes the one id as a string.",
    },
    {
        layer: 'selector',
        action: 'todo.get_items',
        field: 'status',
        sent: { status: 'needs_action' },
        message: 'Value should be a list',
        reason: 'The shipped default is a string on a multiple `select`; the action takes a single string.',
    },
    {
        layer: 'selector',
        action: 'timer.change',
        field: 'duration',
        sent: { duration: 0 },
        message: 'expected dict',
        reason: 'The shipped default is `0` on a `duration` selector; the action takes it as zero seconds.',
    },
    ...[
        'zwave_js.set_config_parameter',
        'zwave_js.bulk_set_partial_config_parameters',
    ].map((action): Exception => ({
        layer: 'selector',
        action,
        field: 'endpoint',
        message: 'expected str',
        sent: { endpoint: 0 },
        reason: 'The shipped default is `0` on a `text` selector; the action takes a number.',
    })),
    {
        layer: 'service',
        action: 'lcn.lock_regulator',
        message: "value must be one of ['R1VARSETPOINT', 'R2VARSETPOINT']",
        sent: { setpoint: 'thrs1' },
        reason: 'The shipped options of `setpoint` are thresholds (`thrs1`...), of which the action takes none.',
    },
    {
        layer: 'service',
        action: 'telegram_bot.set_message_reaction',
        field: 'entity_id',
        message: "not a valid option at 'entity_id'",
        reason: 'The shipped description offers `entity_id`, which the schema of the action does not have.',
    },
    // ticking an optional field fills it with its selector's minimum, or zero,
    // and the action wants more than the selector says
    ...(
        [
            ['besen.start_charging', 'duration', '0:01:00'],
            ['calendar.get_events', 'duration', 'positive duration'],
            ['miele.set_program_oven', 'duration', '0:01:00'],
            ['ntfy.publish', 'delay', '0:00:10'],
            ['portainer.prune_build_cache', 'until', '0:01:00'],
            ['portainer.prune_images', 'until', '0:01:00'],
            ['portainer.recreate_container', 'timeout', '0:01:00'],
            ['saunum.start_session', 'duration', '0:01:00'],
            ['saunum.start_session', 'fan_duration', '0:01:00'],
            ['unifi_access.set_lock_rule', 'interval', '0:01:00'],
        ] as const
    ).map(([action, field, message]): Exception => ({
        layer: 'service',
        action,
        field,
        message,
        reason: 'A ticked field starts at zero, which the action refuses; the selector gives no minimum to start at.',
    })),
    {
        layer: 'service',
        action: 'tplink.sequence_effect',
        field: 'spread',
        message: 'at least 1',
        sent: { spread: 0 },
        reason: 'The shipped default is `0`, which the form sends on ticking the field and the action refuses.',
    },
    {
        layer: 'service',
        action: 'media_player.onkyo_select_hdmi_output',
        message: "required key not provided at 'entity_id'",
        reason: 'The action needs an entity, but its description has neither a target nor an `entity_id` field.',
    },
    ...['add_device', 'play_ringtone', 'remove_device', 'stop_ringtone'].map(
        (name): Exception => ({
            layer: 'service',
            action: `xiaomi_aqara.${name}`,
            message: 'Unknown gateway sid',
            hidesRest: true,
            reason: 'The schema looks the gateway up, and there is none without the hardware.',
        }),
    ),
    // the editor only warns about a media value without its content type, and
    // these actions want it
    ...(
        [
            ['ai_task.generate_data', 'attachments'],
            ['ai_task.generate_image', 'attachments'],
            ['ai_task.evaluate', 'attachments'],
            ['assist_satellite.announce', 'media_id'],
            ['assist_satellite.announce', 'preannounce_media_id'],
            ['assist_satellite.start_conversation', 'start_media_id'],
            ['assist_satellite.start_conversation', 'preannounce_media_id'],
            ['assist_satellite.ask_question', 'question_media_id'],
            ['assist_satellite.ask_question', 'preannounce_media_id'],
            ['collection_image.select_image', 'image'],
            ['immich.upload_file', 'file'],
            ['mastodon.update_profile', 'avatar'],
            ['mastodon.update_profile', 'header'],
            ['nfandroidtv.send_message', 'image'],
            ['nfandroidtv.send_message', 'icon'],
            ['ntfy.publish', 'attach_file'],
            ['opendisplay.upload_image', 'image'],
            // splits `media` into its keys first, so the refusal names none
            ['media_player.play_media', 'media', ''],
        ] as const
    ).map(([action, field, path = `${field}.`]): Exception => ({
        layer: 'service',
        action,
        field,
        variant: 'id-only',
        message: `required key not provided at '${path}media_content_type'`,
        reason: 'The editor warns about a media value without a type and the node sends it as written, which the action refuses.',
    })),
    ...[
        'ai_task.generate_data',
        'ai_task.generate_image',
        'ai_task.evaluate',
    ].map((action): Exception => ({
        layer: 'service',
        action,
        field: 'attachments',
        variant: 'id-only-list',
        message:
            "required key not provided at 'attachments.media_content_type'",
        reason: 'As the value on its own: a list of one without a type is refused too.',
    })),
];

const refuses = (exception: Exception, result: Result) =>
    result.status === 'rejected' &&
    result.layer === exception.layer &&
    result.action === exception.action &&
    result.message.includes(exception.message);

const matches = (exception: Exception, result: Result) =>
    refuses(exception, result) &&
    result.field === exception.field &&
    result.variant === exception.variant &&
    Object.entries(exception.sent ?? {}).every(
        ([name, value]) =>
            result.status === 'rejected' &&
            isDeepStrictEqual(result.data[name], value),
    );

/**
 * Whether the run could have shown the entry's refusal: its action was called
 * in its layer, and its field was not left out.
 */
function ran(exception: Exception, results: readonly Result[]): boolean {
    const found = results.filter(
        (r) => r.layer === exception.layer && r.action === exception.action,
    );
    return (
        found.some((r) => r.status !== 'skipped') &&
        !found.some(
            (r) => r.status === 'skipped' && r.field === exception.field,
        )
    );
}

/**
 * Turns listed rejections into known differences, and finds the entries that no
 * longer fail.
 */
export function applyExceptions(
    results: readonly Result[],
    exceptions: readonly Exception[],
): { results: Result[]; stale: Exception[] } {
    return {
        stale: exceptions.filter(
            (e) => ran(e, results) && !results.some((r) => matches(e, r)),
        ),
        results: results.map((result): Result => {
            if (result.status !== 'rejected') return result;
            const found = exceptions.find((e) => matches(e, result));
            if (found) {
                return {
                    ...result,
                    status: 'excepted',
                    reason: found.reason,
                };
            }
            const { layer, action, field } = result;
            const hidden =
                field !== undefined &&
                exceptions.some((e) => e.hidesRest && refuses(e, result));
            return hidden
                ? {
                      layer,
                      action,
                      field,
                      status: 'skipped',
                      reason: 'behind-known-refusal',
                  }
                : result;
        }),
    };
}
