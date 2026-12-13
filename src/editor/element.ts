/** A node editor's element by id, typed as the component it is. */
export const element = <T extends HTMLElement>(id: string) =>
    document.getElementById(id) as T;
