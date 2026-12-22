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
}

export const manifest: ScreenshotEntry[] = [
    {
        name: 'action_03',
        flow: 'guides/action_node/mustache_templates_01.json',
        node: '522c54b8de855062',
        target: { kind: 'dialog' },
    },
];
