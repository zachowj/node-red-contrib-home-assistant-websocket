import { css, html, LitElement, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';

import { defineElement } from '../../utils/define-element.js';

export type PopoverMode = 'anchor' | 'js';

const MAX_HEIGHT = 300;
const GAP = 2;
// Room kept between the fallback popover and the viewport edge
const EDGE = 8;
let nextId = 0;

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

    // `margin` and `inset` undo the UA [popover] styles, which center it
    static styles = css`
        :host {
            box-sizing: border-box;
            margin: 0;
            inset: auto;
            overflow: auto;
            padding: 0;
            border: 1px solid
                var(
                    --nrwc-border-color-subtle,
                    var(--red-ui-secondary-border-color, #ddd)
                );
            border-radius: 4px;
            background: var(
                --nrwc-background,
                var(--red-ui-secondary-background, #fff)
            );
            color: inherit;
            box-shadow: 0 4px 12px
                var(--nrwc-shadow, var(--red-ui-shadow, rgb(0 0 0 / 0.2)));
        }
    `;

    @property({ attribute: false }) anchor: HTMLElement | null = null;
    @property({ type: Boolean, reflect: true }) open = false;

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

    private get useAnchor(): boolean {
        return (
            !AnchoredPopover.forceFallback &&
            typeof CSS !== 'undefined' &&
            CSS.supports('anchor-name: --a')
        );
    }

    private show(): void {
        const anchor = this.anchor!;
        this.mode = this.useAnchor ? 'anchor' : 'js';
        const s = this.style;
        s.maxHeight = `${MAX_HEIGHT}px`;
        if (this.mode === 'anchor') {
            anchor.style.setProperty('anchor-name', this.anchorName);
            s.setProperty('position-anchor', this.anchorName);
            s.setProperty('position-area', 'block-end span-inline-end');
            s.setProperty('width', 'anchor-size(width)');
            s.setProperty('position-try-fallbacks', 'flip-block');
            s.setProperty('margin-block', `${GAP}px`);
        }
        this.showPopover();
        if (this.mode === 'js') this.place();

        const reposition = () => {
            if (this.mode === 'js') this.place();
        };
        // Capture phase catches scrolls of any ancestor (tray, editable list).
        window.addEventListener('scroll', reposition, true);
        window.addEventListener('resize', reposition);
        // Watches the popover too: content that grows may no longer fit below.
        // Deferred a frame because place() resizes what is being observed.
        let frame = 0;
        const ro = new ResizeObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(reposition);
        });
        ro.observe(anchor);
        ro.observe(this);
        // Viewport-rooted, but clipping by scroll ancestors counts, so this
        // fires when the field scrolls out of the tray or a list.
        const io = new IntersectionObserver((entries) => {
            if (!entries[entries.length - 1].isIntersecting) this.dismiss();
        });
        io.observe(anchor);

        const onKey = (e: KeyboardEvent) => {
            // An Escape during IME composition cancels the composition only
            if (e.key !== 'Escape' || e.isComposing) return;
            e.preventDefault();
            e.stopPropagation();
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
            () => window.removeEventListener('scroll', reposition, true),
            () => window.removeEventListener('resize', reposition),
            () => ro.disconnect(),
            () => cancelAnimationFrame(frame),
            () => io.disconnect(),
            () => window.removeEventListener('keydown', onKey, true),
            () => document.removeEventListener('pointerdown', onPointer, true),
            () => anchor.style.removeProperty('anchor-name'),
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
        this.dispatchEvent(
            new CustomEvent('popover-close', { bubbles: true, composed: true }),
        );
    }

    private place(): void {
        const r = this.anchor!.getBoundingClientRect();
        const s = this.style;
        const below = window.innerHeight - r.bottom - EDGE;
        const above = r.top - EDGE;
        // scrollHeight is the content's height even while max-height clamps it
        const natural = Math.min(
            MAX_HEIGHT,
            this.scrollHeight + this.offsetHeight - this.clientHeight,
        );
        const goAbove = natural > below && above > below;
        s.position = 'fixed';
        s.left = `${r.left}px`;
        s.width = `${r.width}px`;
        if (goAbove) {
            s.top = 'auto';
            s.bottom = `${window.innerHeight - r.top + GAP}px`;
            s.maxHeight = `${Math.min(MAX_HEIGHT, above)}px`;
        } else {
            s.bottom = 'auto';
            s.top = `${r.bottom + GAP}px`;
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
