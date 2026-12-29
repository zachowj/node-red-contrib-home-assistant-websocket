/**
 * For `pointerenter`: the hovered element gets `text` as its tooltip while it
 * is too narrow to show all of it.
 */
export function titleWhenCut(text: string) {
    return ({ currentTarget }: Event) => {
        const el = currentTarget as HTMLElement;
        el.title = el.scrollWidth > el.clientWidth ? text : '';
    };
}

/** `titleWhenCut` for an element whose text something else fills in. */
export function titleOfCutContent(event: Event) {
    const el = event.currentTarget as HTMLElement;
    titleWhenCut(el.textContent!.trim())(event);
}
