/** What part of the edit dialog an image shows. */
export type CaptureTarget =
    /** The whole dialog form. */
    | { kind: 'dialog' }
    /** The dialog with the named tab (e.g. `Properties`) selected. */
    | { kind: 'tab'; tab: string }
    /** The dialog scrolled down by this many pixels. */
    | { kind: 'scroll'; top: number };

export interface ScreenshotEntry {
    /** Output image name: `<name>.png` and `<name>-dark.png` in `docs/images/`. */
    name: string;
    /** Example flow, relative to `examples/`. */
    flow: string;
    /** Id of the node whose edit dialog is captured. */
    node: string;
    target: CaptureTarget;
    /** Display names for ids the flow has from Home Assistant (hashes, not slugs). */
    names?: Record<string, string>;
}

export const manifest: ScreenshotEntry[] = [
    {
        name: 'action_03',
        flow: 'guides/action_node/mustache_templates_01.json',
        node: '522c54b8de855062',
        target: { kind: 'dialog' },
        names: { '75a88dfa58844f8aad752dde5bc51fc7': 'Laundry Room' },
    },
    {
        name: 'action_02',
        flow: 'guides/action_node/jsonata_arithmetic.json',
        node: '8d2e6b4a1c9f3705',
        target: { kind: 'dialog' },
    },
    {
        name: 'action_05',
        flow: 'guides/action_node/door_sensor_tts.json',
        node: '4e016826f6497b79',
        target: { kind: 'dialog' },
    },
    {
        name: 'action_06',
        flow: 'guides/action_node/homeassistant_domain.json',
        node: '5f3a9c1d2b7e4a60',
        target: { kind: 'dialog' },
    },
    {
        name: 'action_08',
        flow: 'guides/action_node/entity_id_list.json',
        node: 'cafbf446.080928',
        target: { kind: 'dialog' },
    },
    {
        name: 'first-automation_02',
        flow: 'guides/first-automation/complete-automation.json',
        node: 'b74ada49.d7e408',
        target: { kind: 'dialog' },
    },
    {
        name: 'first-automation_04',
        flow: 'guides/first-automation/complete-automation.json',
        node: 'da5ff3e0.cbb2a',
        target: { kind: 'dialog' },
    },
    {
        name: 'jsonata_value_example',
        flow: 'cookbook/jsonata-examples/events-state.json',
        node: '27857c0c670e452b',
        target: { kind: 'dialog' },
    },
    {
        name: 'jsonata_boolean_example',
        flow: 'cookbook/jsonata-examples/events-state.json',
        node: 'e27b6ee2807af2eb',
        target: { kind: 'dialog' },
    },
];
