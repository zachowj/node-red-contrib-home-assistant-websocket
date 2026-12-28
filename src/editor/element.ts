/** A node editor's element by id, typed as the component it is. */
export const element = <T extends HTMLElement>(id: string) =>
    document.getElementById(id) as T;

/** The open dialog's field `node-input-<id>`, if it has one. */
export const findField = (id: string) =>
    document.getElementById(`node-input-${id}`) as HTMLInputElement | null;

/** Shows or hides an element; nothing happens without one. */
export function show(
    target: HTMLElement | null | undefined,
    visible: boolean,
): void {
    if (target) target.style.display = visible ? '' : 'none';
}
