import {
    css,
    type CSSResultGroup,
    html,
    LitElement,
    type PropertyValues,
} from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';

export type PopoverMode = 'anchor' | 'js';

const MAX_HEIGHT = 300;
const GAP = 2;
// Room kept between the fallback popover and the viewport edge
const EDGE = 8;
let nextId = 0;

// Every inline style either positioning path sets
const POSITION_PROPERTIES = [
    'position',
    'position-anchor',
    'position-area',
    'position-try-fallbacks',
    'margin-block',
    'left',
    'top',
    'bottom',
    'width',
    'max-height',
];

// Follows slots and shadow hosts, the way the anchor is actually rendered
function shadowRootsAround(el: Element): ShadowRoot[] {
    const roots: ShadowRoot[] = [];
    let node: Node | null = el;
    while (node) {
        if (node instanceof ShadowRoot) roots.push(node);
        node =
            node instanceof ShadowRoot
                ? node.host
                : ((node as Element).assignedSlot ?? node.parentNode);
    }
    return roots;
}

/**
 * Popover primitive that lives in the top layer (so the edit tray's overflow
 * cannot clip it), stays attached to its anchor, and closes when the anchor
 * scrolls out of view. Slotted content is the popover body.
 *
 * Uses CSS anchor positioning with `flip-block` where supported, otherwise a
 * JS fallback (`position: fixed`, measured, flipped above when cramped).
 *
 * Fires `popover-close` when it dismisses itself (Escape, outside pointer
 * press, anchor scrolled out of view); `open` is set to false first.
 */
export class AnchoredPopover extends LitElement {
    /** Test-only: force the JS positioning fallback. */
    static forceFallback = false;

    // Open popovers, newest last
    private static openStack: AnchoredPopover[] = [];

    // `margin` and `inset` undo the UA [popover] styles, which center it
    static styles: CSSResultGroup = css`
        :host {
            box-sizing: border-box;
            margin: 0;
            inset: auto;
            overflow: auto;
            padding: 0;
            border: 1px solid var(--nrwc-border-color-subtle, #ddd);
            border-radius: 4px;
            background: var(--nrwc-background, #fff);
            color: inherit;
            box-shadow: 0 4px 12px var(--nrwc-shadow, rgb(0 0 0 / 0.2));
        }
    `;

    @property({ attribute: false }) anchor: HTMLElement | null = null;
    @property({ type: Boolean, reflect: true }) open = false;
    /** Which edge of the anchor the popover lines up with. */
    @property() align: 'start' | 'end' = 'start';

    /** Positioning path currently in use. */
    mode: PopoverMode = 'js';

    private cleanup: (() => void)[] = [];
    private anchorName = `--ha-ws-anchor-${nextId++}`;

    protected render() {
        return html`<slot></slot>`;
    }

    connectedCallback(): void {
        super.connectedCallback();
        this.setAttribute('popover', 'manual');
        // Disconnecting tears down, so a moved element has to be shown again
        if (this.hasUpdated) this.requestUpdate('open');
    }

    disconnectedCallback(): void {
        super.disconnectedCallback();
        this.teardown();
    }

    protected updated(changed: PropertyValues<this>): void {
        if (changed.has('open') || changed.has('anchor')) {
            this.teardown();
            if (this.open && this.anchor && this.isConnected) this.show();
        }
    }

    // Anchor names are tree-scoped, so CSS can't reach into another tree
    private canUseAnchor(anchor: HTMLElement): boolean {
        return (
            !AnchoredPopover.forceFallback &&
            anchor.getRootNode() === this.getRootNode() &&
            CSS.supports('anchor-name: --a')
        );
    }

    private show(): void {
        const anchor = this.anchor!;
        this.mode = this.canUseAnchor(anchor) ? 'anchor' : 'js';
        const s = this.style;
        const ownName = anchor.style.getPropertyValue('anchor-name');
        // A reopen may switch paths, so drop what the other one left behind
        POSITION_PROPERTIES.forEach((name) => s.removeProperty(name));
        if (this.mode === 'anchor') {
            anchor.style.setProperty('anchor-name', this.anchorName);
            s.setProperty('position-anchor', this.anchorName);
            s.setProperty(
                'position-area',
                this.align === 'end'
                    ? 'block-end span-inline-start'
                    : 'block-end span-inline-end',
            );
            s.setProperty('width', 'anchor-size(width)');
            // flip-inline: a popover wider than its anchor can hit the edge
            s.setProperty(
                'position-try-fallbacks',
                'flip-block, flip-inline, flip-block flip-inline',
            );
            s.setProperty('margin-block', `${GAP}px`);
        }
        this.showPopover();
        AnchoredPopover.openStack.push(this);

        const reposition = () => {
            if (this.mode === 'js') this.place();
            else this.limitHeight();
        };
        reposition();

        // `scroll` isn't composed: each shadow root around the anchor needs
        // its own listener. Capture catches the scrollers inside each.
        const roots = [window, ...shadowRootsAround(anchor)];
        roots.forEach((r) => r.addEventListener('scroll', reposition, true));
        window.addEventListener('resize', reposition);
        // Watches the popover too: content that grows may no longer fit below.
        // Deferred a frame because place() resizes what is being observed.
        let frame = 0;
        const resizeObserver = new ResizeObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(reposition);
        });
        resizeObserver.observe(anchor);
        resizeObserver.observe(this);
        // Viewport-rooted, but clipping by scroll ancestors counts, so this
        // fires when the field scrolls out of the tray or a list.
        const viewObserver = new IntersectionObserver((entries) => {
            if (!entries[entries.length - 1].isIntersecting) this.dismiss();
        });
        viewObserver.observe(anchor);

        const onKey = (e: KeyboardEvent) => {
            // An Escape during IME composition cancels the composition only
            if (e.key !== 'Escape' || e.isComposing) return;
            // Every open popover hears it; only the newest takes it
            const stack = AnchoredPopover.openStack;
            if (stack[stack.length - 1] !== this) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            this.dismiss();
        };
        const onPointer = (e: Event) => {
            const path = e.composedPath();
            if (path.includes(this) || path.includes(anchor)) return;
            this.dismiss();
        };
        window.addEventListener('keydown', onKey, true);
        document.addEventListener('pointerdown', onPointer, true);

        this.cleanup = [
            () =>
                roots.forEach((r) =>
                    r.removeEventListener('scroll', reposition, true),
                ),
            () => window.removeEventListener('resize', reposition),
            () => resizeObserver.disconnect(),
            () => cancelAnimationFrame(frame),
            () => viewObserver.disconnect(),
            () => window.removeEventListener('keydown', onKey, true),
            () => document.removeEventListener('pointerdown', onPointer, true),
            () => anchor.style.setProperty('anchor-name', ownName),
            () => {
                const stack = AnchoredPopover.openStack;
                stack.splice(stack.indexOf(this), 1);
            },
        ];
    }

    private teardown(): void {
        this.cleanup.forEach((fn) => fn());
        this.cleanup = [];
        if (this.matches(':popover-open')) this.hidePopover();
    }

    private dismiss(): void {
        if (!this.open) return;
        this.open = false;
        this.teardown();
        this.notifyClosed();
    }

    protected notifyClosed(): void {
        this.dispatchEvent(
            new CustomEvent('popover-close', { bubbles: true, composed: true }),
        );
    }

    // Room for the popover above and below the anchor
    private space(): { rect: DOMRect; above: number; below: number } {
        const rect = this.anchor!.getBoundingClientRect();
        return {
            rect,
            above: rect.top - EDGE,
            below: window.innerHeight - rect.bottom - EDGE,
        };
    }

    // CSS flips a popover that doesn't fit, so it must fit at least one side
    private limitHeight(): void {
        const { above, below } = this.space();
        this.style.maxHeight = `${Math.min(MAX_HEIGHT, Math.max(above, below))}px`;
    }

    private place(): void {
        const { rect, above, below } = this.space();
        const s = this.style;
        // scrollHeight is the content's height even while max-height clamps it
        const natural = Math.min(
            MAX_HEIGHT,
            this.scrollHeight + this.offsetHeight - this.clientHeight,
        );
        const goAbove = natural > below && above > below;
        s.position = 'fixed';
        s.width = `${rect.width}px`;
        // a `min-width` on the popover can make it wider than its anchor
        const left =
            this.align === 'end' ? rect.right - this.offsetWidth : rect.left;
        s.left = `${Math.max(
            0,
            Math.min(left, window.innerWidth - EDGE - this.offsetWidth),
        )}px`;
        if (goAbove) {
            s.top = 'auto';
            s.bottom = `${window.innerHeight - rect.top + GAP}px`;
            s.maxHeight = `${Math.min(MAX_HEIGHT, above)}px`;
        } else {
            s.bottom = 'auto';
            s.top = `${rect.bottom + GAP}px`;
            s.maxHeight = `${Math.min(MAX_HEIGHT, below)}px`;
        }
    }
}

defineElement('ha-ws-anchored-popover', AnchoredPopover);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-anchored-popover': AnchoredPopover;
    }
}
