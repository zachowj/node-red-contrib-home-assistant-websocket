/**
 * Icons a node editor passes to a component: an inline SVG string, such as
 * one from `NR_TYPE_ICONS` or `FA_ICONS`. CSS class icons (`fa fa-…`) aren't
 * supported: document stylesheets don't reach into a shadow root.
 */
import { html, nothing } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';

export function isSvgIcon(icon: string | undefined): boolean {
    return !!icon?.trimStart().startsWith('<svg');
}

/**
 * The icon as a 13px box, hidden from screen readers: the text names it.
 * Anything but an SVG string renders nothing.
 */
export function renderIcon(icon: string | undefined) {
    if (!isSvgIcon(icon)) return nothing;
    return html`<span class="nrwc-icon" aria-hidden="true"
        >${unsafeHTML(icon)}</span
    >`;
}

/** An empty icon box, to line a text up with ones that have an icon. */
export function renderIconSpace() {
    return html`<span class="nrwc-icon" aria-hidden="true"></span>`;
}

export const ICON_STYLES = `
.nrwc-icon {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 13px;
    font-size: 13px;
}
/* a flex item, so it can overflow the box evenly */
.nrwc-icon svg { display: block; flex: none; width: 13px; height: 13px; }
.nrwc-icon svg.nr-type-icon { height: 18px; }
/* a Home Assistant icon, drawn for a larger box than the glyphs */
.nrwc-icon svg.ha-icon { width: 16px; height: 16px; fill: currentcolor; }
`;
