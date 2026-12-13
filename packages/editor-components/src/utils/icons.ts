/**
 * Icons a node editor passes to a component: an inline SVG string, or a CSS
 * class string such as `fa fa-envelope-o`.
 */
import { html } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';

export function isSvgIcon(icon: string | undefined): boolean {
    return !!icon?.trimStart().startsWith('<svg');
}

/** The icon as a 13px box, hidden from screen readers: the text names it. */
export function renderIcon(icon: string) {
    return html`<span class="nrwc-icon" aria-hidden="true"
        >${
            isSvgIcon(icon) ? unsafeHTML(icon) : html`<i class=${icon}></i>`
        }</span
    >`;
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
`;

/**
 * Document stylesheets don't reach into a shadow root: copy them in, so CSS
 * class icons (Font Awesome) render there. Safe to call again.
 */
export function injectIconStylesheets(root: ShadowRoot): void {
    if (root.querySelector('style[data-icon-styles]')) return;
    const nodes = document.querySelectorAll(
        'head link[rel="stylesheet"], head style',
    );
    nodes.forEach((node) => {
        let style: HTMLElement;
        if (node instanceof HTMLLinkElement) {
            if (!node.href) return;
            style = document.createElement('style');
            style.textContent = `@import url("${node.href}");`;
        } else {
            style = node.cloneNode(true) as HTMLElement;
        }
        style.setAttribute('data-icon-styles', '');
        root.appendChild(style);
    });
}
