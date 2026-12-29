/** A node editor's element by id, typed as the component it is. */
export const element = <T extends HTMLElement>(id: string) =>
    document.getElementById(id) as T;

/** The open dialog's field `node-input-<id>`, if it has one. */
export const findField = (id: string) =>
    document.getElementById(`node-input-${id}`) as HTMLInputElement | null;

/**
 * The field `node-config-input-<id>` in the dialog of the config node `nodeId`,
 * if that is open. `ha.setup` puts the node's id on the dialog.
 */
export const findConfigField = (id: string, nodeId: string) =>
    document.querySelector<HTMLInputElement>(
        `[data-node-id="${nodeId}"] #node-config-input-${id}`,
    );

/** Shows or hides an element; nothing happens without one. */
export function show(
    target: HTMLElement | null | undefined,
    visible: boolean,
): void {
    if (target) target.style.display = visible ? '' : 'none';
}
