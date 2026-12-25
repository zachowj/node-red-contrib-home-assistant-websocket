import type { Unreached } from './result';

export type ExpectedUnreached = Partial<
    Record<Unreached['reason'], readonly string[]>
>;

/**
 * What the service layer can't get to on the pinned image, by reason.
 * `not registered`: needs a config entry, hardware, an account or Supervisor.
 */
export const EXPECTED_UNREACHED: ExpectedUnreached = {
    'not registered': [
        'elkm1.alarm_bypass',
        'elkm1.alarm_clear_bypass',
        'elkm1.alarm_arm_home_instant',
        'elkm1.alarm_arm_night_instant',
        'elkm1.alarm_arm_vacation',
        'elkm1.alarm_display_message',
        'elkm1.set_time',
        'elkm1.speak_phrase',
        'elkm1.speak_word',
        'elkm1.sensor_counter_refresh',
        'elkm1.sensor_counter_set',
        'elkm1.sensor_zone_bypass',
        'elkm1.sensor_zone_trigger',
        'elkm1.switch_output_turn_on_for',
        'evohome.set_system_mode',
        'evohome.refresh_system',
        'evohome.set_zone_override',
        'evohome.set_dhw_override',
        'google.create_event',
        'hassio.addon_start',
        'hassio.addon_restart',
        'hassio.addon_stdin',
        'hassio.addon_stop',
        'hassio.app_start',
        'hassio.app_restart',
        'hassio.app_stdin',
        'hassio.app_stop',
        'hassio.host_reboot',
        'hassio.host_shutdown',
        'hassio.backup_full',
        'hassio.backup_partial',
        'hassio.restore_full',
        'hassio.restore_partial',
        'hassio.mount_reload',
        'homematicip_cloud.activate_eco_mode_with_duration',
        'homematicip_cloud.activate_eco_mode_with_period',
        'homematicip_cloud.activate_vacation',
        'homematicip_cloud.deactivate_eco_mode',
        'homematicip_cloud.deactivate_vacation',
        'homematicip_cloud.set_active_climate_profile',
        'homematicip_cloud.dump_hap_config',
        'homematicip_cloud.reset_energy_counter',
        'homematicip_cloud.set_home_cooling_mode',
        'homematicip_cloud.arm_anyway',
        'homematicip_cloud.pull_latch',
        'keba.request_data',
        'keba.authorize',
        'keba.deauthorize',
        'keba.set_energy',
        'keba.set_current',
        'keba.enable',
        'keba.disable',
        'keba.set_failsafe',
        'neopool.get_device_time',
        'neopool.set_device_time',
        'nest.set_fan_timer',
        'octoprint.printer_connect',
        'pilight.send',
        'remember_the_milk.create_task',
        'remember_the_milk.complete_task',
        'sofar.set_feed_in_limit',
        'sofar.set_active_power_limit',
        'sofar.set_passive_mode_timeout',
        'sofar.set_passive_mode_power',
        'sofar.set_battery_cutoffs',
        'songpal.set_sound_setting',
        'tts.say',
        'vallox.set_profile_fan_speed_home',
        'vallox.set_profile_fan_speed_away',
        'vallox.set_profile_fan_speed_boost',
        'vallox.set_profile',
    ],
    'required field not filled': [
        'wilight.set_watering_time',
        'wilight.set_trigger',
        'wilight.set_pause_time',
    ],
};

// the check's own choice, see service-layer.ts
const LEFT_ALONE: readonly Unreached['reason'][] = [
    'would stop Home Assistant',
    'would exhaust the machine',
];

/**
 * The actions not reached that nothing explains, and the listed ones that are
 * no longer unreached for that reason.
 */
export function compareUnreached(
    unreached: readonly Unreached[],
    expected: ExpectedUnreached,
): { unexpected: Unreached[]; stale: string[] } {
    return {
        unexpected: unreached.filter(
            ({ action, reason }) =>
                !LEFT_ALONE.includes(reason) &&
                !expected[reason]?.includes(action),
        ),
        stale: Object.entries(expected).flatMap(([reason, actions]) =>
            actions.filter(
                (action) =>
                    !unreached.some(
                        (u) => u.action === action && u.reason === reason,
                    ),
            ),
        ),
    };
}
