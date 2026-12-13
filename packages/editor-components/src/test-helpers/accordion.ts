export function accordionDetails(item: Element): HTMLDetailsElement {
    const element = item.shadowRoot?.querySelector('details');
    if (!element) throw new Error('accordion item has no details element');
    return element;
}

export function accordionSummary(item: Element): HTMLElement {
    const element = item.shadowRoot?.querySelector('summary');
    if (!element) throw new Error('accordion item has no summary element');
    return element;
}
