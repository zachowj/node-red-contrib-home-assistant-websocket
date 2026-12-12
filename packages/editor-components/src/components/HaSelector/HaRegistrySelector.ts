import '@vaadin/combo-box';

import { css, html, LitElement, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';

/**
 * A single item shown in the selector dropdown.
 */
export interface HaSelectorItem {
    /** Display label shown in the dropdown. */
    label: string;
    /** The actual value emitted on selection. */
    value: string;
    /** Optional secondary line shown below the label (e.g. entity domain or area). */
    description?: string;
}

/**
 * Data source configuration for HaRegistrySelector.
 *
 * Priority order (highest → lowest):
 *   1. `items` property — direct array injection.
 *   2. `globalVar` — name of a `window.*` property (dot-notation supported,
 *      e.g. `"homeAssistant.entities"`). Populated externally by a websocket
 *      or Node-RED node.
 *   3. `apiUrl` — HTTP endpoint fetched with `credentials: 'include'`.
 *
 * Re-fetch/re-read at any time by calling `.refresh()` on the element.
 *
 * The element also listens for the document event `ha-registry-updated` with
 * `detail.type` matching the element's `registryType` property so that
 * websocket consumers can push updates without polling.
 */

/**
 * Abstract base class for Home Assistant registry selectors.
 *
 * Subclasses must implement:
 *   - `registryType` static readonly string (used for event filtering)
 *   - `_transformItems(rawData: unknown[]): HaSelectorItem[]`
 *
 * Subclasses should be decorated with `@customElement(...)`.
 */
export abstract class HaRegistrySelector extends LitElement {
    // ── Public API ─────────────────────────────────────────────────────────────

    /** Currently selected value. */
    @property({ type: String }) value: string = '';

    /** Label rendered above the combo-box. Hidden when empty. */
    @property({ type: String }) label: string = '';

    /** Placeholder shown when no value is selected. */
    @property({ type: String }) placeholder: string = '';

    /** Disables the combo-box. */
    @property({ type: Boolean, reflect: true }) disabled: boolean = false;

    /**
     * Directly inject items — takes priority over globalVar and apiUrl.
     * Setting this clears any previously fetched data.
     */
    @property({ type: Array })
    set items(v: HaSelectorItem[] | undefined) {
        const old = this._manualItems;
        this._manualItems = v ?? null;
        if (old !== this._manualItems) this.requestUpdate('items', old);
        if (this._manualItems) this._resolvedItems = this._manualItems;
    }

    get items(): HaSelectorItem[] | undefined {
        return this._manualItems ?? undefined;
    }

    /**
     * `window` property name to read from, e.g. `"__haEntities"`.
     * Dot-notation is supported: `"homeAssistant.states"`.
     */
    @property({ type: String, attribute: 'global-var' }) globalVar: string = '';

    /** HTTP endpoint to fall back to when no items/globalVar is available. */
    @property({ type: String, attribute: 'api-url' }) apiUrl: string = '';

    /**
     * Registry type identifier, e.g. `"entity"`, `"area"`, `"floor"`.
     * Used to filter `ha-registry-updated` document events.
     * Subclasses should set this as a class-level default.
     */
    @property({ type: String }) registryType: string = '';

    // ── Internal state ──────────────────────────────────────────────────────────

    @state() protected _resolvedItems: HaSelectorItem[] = [];
    @state() protected _loading: boolean = false;
    @state() protected _error: string | null = null;
    @state() private _filterText: string = '';

    private _manualItems: HaSelectorItem[] | null = null;
    private _boundRegistryUpdated!: (e: Event) => void;
    private _faStylesInjected = false;

    // ── Abstract contract ───────────────────────────────────────────────────────

    /**
     * Transform raw data from globalVar or apiUrl into HaSelectorItem[].
     * Implementations should be defensive — raw data comes from external sources.
     */
    protected abstract _transformItems(rawData: unknown[]): HaSelectorItem[];

    /**
     * Narrow the active items (from any source) before search filtering. Runs on every
     * render, so subclasses can filter on their own reactive properties. Default: all items.
     */
    protected _visibleItems(items: HaSelectorItem[]): HaSelectorItem[] {
        return items;
    }

    // ── Lifecycle ───────────────────────────────────────────────────────────────

    connectedCallback() {
        super.connectedCallback();
        this._boundRegistryUpdated = this._onRegistryUpdated.bind(this);
        document.addEventListener(
            'ha-registry-updated',
            this._boundRegistryUpdated,
        );
        this._injectFAStyles();
        if (!this._manualItems) this._loadItems();
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        document.removeEventListener(
            'ha-registry-updated',
            this._boundRegistryUpdated,
        );
    }

    protected override updated(changedProps: PropertyValues) {
        // If globalVar or apiUrl changed, reload
        if (
            (changedProps.has('globalVar') || changedProps.has('apiUrl')) &&
            !this._manualItems
        ) {
            this._loadItems();
        }
    }

    private _injectFAStyles() {
        const shadowRoot = this.shadowRoot;
        if (this._faStylesInjected || !shadowRoot) return;
        this._faStylesInjected = true;
        document
            .querySelectorAll('head link[rel="stylesheet"], head style')
            .forEach((node) => {
                if (node.tagName === 'LINK') {
                    const href = (node as HTMLLinkElement).href;
                    if (href) {
                        const style = document.createElement('style');
                        style.setAttribute('data-fa-styles', '');
                        style.textContent = `@import url("${href}");`;
                        shadowRoot.appendChild(style);
                    }
                } else {
                    const clone = node.cloneNode(true) as HTMLElement;
                    clone.setAttribute('data-fa-styles', '');
                    shadowRoot.appendChild(clone);
                }
            });
    }

    // ── Public methods ──────────────────────────────────────────────────────────

    /**
     * Reload items from globalVar or apiUrl.
     * No-op when items were injected directly via the `items` property.
     */
    refresh(): void {
        if (this._manualItems) return;
        this._loadItems();
    }

    // ── Private helpers ─────────────────────────────────────────────────────────

    private _onRegistryUpdated(e: Event) {
        const evt = e as CustomEvent<{ type?: string; data?: unknown[] }>;
        if (evt.detail?.type && evt.detail.type !== this.registryType) return;
        if (Array.isArray(evt.detail?.data)) {
            this._resolvedItems = this._transformItems(evt.detail.data);
        } else {
            this._loadItems();
        }
    }

    private async _loadItems(): Promise<void> {
        this._error = null;

        // 1. Global variable
        if (this.globalVar) {
            const data = this._readGlobalVar(this.globalVar);
            if (Array.isArray(data) && data.length > 0) {
                this._resolvedItems = this._transformItems(data);
                return;
            }
        }

        // 2. HTTP endpoint
        if (this.apiUrl) {
            this._loading = true;
            try {
                const res = await fetch(this.apiUrl, {
                    credentials: 'include',
                });
                if (!res.ok)
                    throw new Error(`HTTP ${res.status}: ${res.statusText}`);
                const json: unknown = await res.json();
                this._resolvedItems = this._transformItems(
                    Array.isArray(json) ? json : [],
                );
            } catch (err) {
                this._error = (err as Error).message;
                this._resolvedItems = [];
            } finally {
                this._loading = false;
            }
        }
    }

    /**
     * Read a dot-notation path from `window`, e.g. `"homeAssistant.entities"`.
     */
    private _readGlobalVar(path: string): unknown {
        const parts = path.split('.');
        let cursor: unknown = window;
        for (const part of parts) {
            if (cursor == null || typeof cursor !== 'object') return undefined;
            cursor = (cursor as Record<string, unknown>)[part];
        }
        return cursor;
    }

    // ── Styles ──────────────────────────────────────────────────────────────────

    static styles = css`
        :host {
            display: block;
            font-family: var(
                --nrwc-font-family,
                'Helvetica Neue',
                Arial,
                Helvetica,
                sans-serif
            );
            font-size: var(--nrwc-font-size, 14px);
            color: var(--nrwc-text-color, #333);
        }

        :host([disabled]) {
            opacity: 0.6;
            pointer-events: none;
        }

        .wrapper {
            display: flex;
            flex-direction: column;
            gap: 4px;
            width: 100%;
        }

        label {
            font-size: 11px;
            font-weight: 500;
            color: var(--nrwc-text-color-placeholder, #666);
        }

        vaadin-combo-box {
            width: 100%;
            font-size: 13px;
            font-family: var(
                --nrwc-font-family,
                'Helvetica Neue',
                Arial,
                Helvetica,
                sans-serif
            );
            /* CSS custom property overrides for Vaadin internals */
            --vaadin-input-field-height: 36px;
            --vaadin-input-field-border-radius: 3px;
            --vaadin-input-field-border-color: var(--nrwc-border-color, #ccc);
            --vaadin-input-field-background: var(--nrwc-input-background, #fff);
        }

        vaadin-combo-box::part(input-field) {
            height: 36px;
            min-height: 36px;
            border-radius: 3px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            background: var(--nrwc-input-background, #fff);
            font-size: 13px;
            font-family: inherit;
            box-sizing: border-box;
            padding: 0 8px;
        }

        vaadin-combo-box::part(toggle-button) {
            color: var(--nrwc-text-color-placeholder, #666);
        }

        .input-row {
            display: flex;
            align-items: center;
            gap: 4px;
            width: 100%;
        }

        .input-row vaadin-combo-box {
            flex: 1 1 0%;
            min-width: 0;
        }

        .copy-btn {
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 28px;
            height: 36px;
            padding: 0;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 3px;
            background: var(--nrwc-button-background, #efefef);
            color: var(--nrwc-text-color-placeholder, #666);
            cursor: pointer;
            font-size: 13px;
            transition:
                background 0.15s,
                color 0.15s,
                border-color 0.15s;
            box-sizing: border-box;
        }

        .copy-btn:hover {
            background: var(--nrwc-background-hover, #e6e6e6);
            border-color: var(--nrwc-border-color-strong, #bbb);
        }

        .copy-btn.copied {
            color: var(--nrwc-color-success, #3a3);
            border-color: var(--nrwc-color-success, #3a3);
        }

        .copy-btn:disabled {
            opacity: 0.4;
            cursor: default;
            pointer-events: none;
        }

        .error {
            font-size: 11px;
            color: var(--nrwc-text-color-error, #ad1625);
            margin-top: 2px;
        }

        .status {
            font-size: 11px;
            color: var(--nrwc-text-color-muted, #aaa);
            font-style: italic;
            margin-top: 2px;
        }
    `;

    @state() private _copied: boolean = false;
    private _copiedTimeout: ReturnType<typeof setTimeout> | null = null;

    private _copyValue() {
        if (!this.value) return;
        navigator.clipboard.writeText(this.value).then(() => {
            this._copied = true;
            if (this._copiedTimeout) clearTimeout(this._copiedTimeout);
            this._copiedTimeout = setTimeout(() => {
                this._copied = false;
                this._copiedTimeout = null;
            }, 1500);
        });
    }

    // ── Item renderer ───────────────────────────────────────────────────────────

    /**
     * Vaadin combo-box renderer: shows `label` on line 1 and `description`
     * (e.g. entity_id) on line 2 when present.
     */
    private _itemRenderer = (
        root: HTMLElement,
        _combo: unknown,
        model: { item: HaSelectorItem },
    ) => {
        if (!root.firstElementChild) {
            const wrapper = document.createElement('div');
            wrapper.style.cssText =
                'display:flex;flex-direction:column;gap:1px;padding:2px 0;line-height:1.3;min-width:0;overflow:hidden';
            const labelEl = document.createElement('span');
            labelEl.className = 'item-label';
            labelEl.style.cssText =
                'font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
            const descEl = document.createElement('span');
            descEl.className = 'item-desc';
            const mutedColor =
                getComputedStyle(this)
                    .getPropertyValue('--nrwc-text-color-placeholder')
                    .trim() || '#666';
            descEl.style.cssText = `font-size:11px;color:${mutedColor};white-space:nowrap;overflow:hidden;text-overflow:ellipsis`;
            wrapper.appendChild(labelEl);
            wrapper.appendChild(descEl);
            root.appendChild(wrapper);
        }
        const labelEl = root.querySelector('.item-label') as HTMLElement;
        const descEl = root.querySelector('.item-desc') as HTMLElement;
        const item = model.item;
        labelEl.textContent = item.label;
        if (item.description && item.description !== item.label) {
            descEl.textContent = item.description;
            descEl.style.display = '';
        } else {
            descEl.style.display = 'none';
        }
    };

    // ── Render ──────────────────────────────────────────────────────────────────

    /**
     * Score a single token against a text string.
     * 3 = prefix match, 2 = substring match, 1 = subsequence match, 0 = no match.
     */
    private _fuzzyScore(text: string, token: string): number {
        if (text.startsWith(token)) return 3;
        if (text.includes(token)) return 2;
        // subsequence: all chars of token appear in order inside text
        let ti = 0;
        for (let i = 0; i < text.length && ti < token.length; i++) {
            if (text[i] === token[ti]) ti++;
        }
        return ti === token.length ? 1 : 0;
    }

    /**
     * Filter and rank items against the current filter text.
     *
     * Ranking (per token, best of label vs description wins):
     *   3 — prefix match    e.g. "lig"  → "light.kitchen"  (highest quality)
     *   2 — substring match e.g. "itch" → "light.kitchen"
     *   1 — subsequence     e.g. "ltk"  → "light.kitchen"  (chars in order, non-consecutive)
     *   0 — no match        token disqualifies the item entirely
     *
     * Multi-word queries use AND logic — every token must match (label OR description).
     * Token scores are summed; items are sorted descending so the best matches appear first.
     */
    private _getFilteredItems(items: HaSelectorItem[]): HaSelectorItem[] {
        const q = this._filterText.toLowerCase().trim();
        if (!q) return items;
        // split on whitespace so "kitchen light" requires both words to match
        const tokens = q.split(/\s+/);

        const scored: Array<{ item: HaSelectorItem; score: number }> = [];
        for (const item of items) {
            const label = item.label.toLowerCase();
            const desc = (item.description ?? '').toLowerCase();
            let total = 0;
            let matched = true;
            for (const token of tokens) {
                // take the best score across both searchable fields
                const s = Math.max(
                    this._fuzzyScore(label, token),
                    this._fuzzyScore(desc, token),
                );
                if (s === 0) {
                    // token not found in either field — exclude item
                    matched = false;
                    break;
                }
                total += s; // accumulate: multi-word high-quality matches rank higher
            }
            if (matched) scored.push({ item, score: total });
        }

        // descending sort: highest total score (= best / most specific match) first
        scored.sort((a, b) => b.score - a.score);
        return scored.map((s) => s.item);
    }

    override render() {
        const activeItems = this._visibleItems(
            this._manualItems ?? this._resolvedItems,
        );
        const filteredItems = this._getFilteredItems(activeItems);
        const placeholder = this._loading ? 'Loading…' : this.placeholder;

        return html`
            <div class="wrapper">
                ${this.label ? html`<label>${this.label}</label>` : ''}
                <div class="input-row">
                    <vaadin-combo-box
                        allow-custom-value
                        clear-button-visible
                        item-label-path="label"
                        item-value-path="value"
                        .items=${activeItems}
                        .filteredItems=${filteredItems}
                        .value=${this.value}
                        .placeholder=${placeholder}
                        .renderer=${this._itemRenderer}
                        ?disabled=${this.disabled || this._loading}
                        @filter-changed=${(
                            e: CustomEvent<{ value: string }>,
                        ) => {
                            this._filterText = e.detail.value;
                        }}
                        @value-changed=${this._onValueChanged}
                    ></vaadin-combo-box>
                    <button
                        class="copy-btn ${this._copied ? 'copied' : ''}"
                        title="Copy entity ID"
                        ?disabled=${!this.value}
                        @click=${this._copyValue}
                    >
                        ${this._copied ? html`<i class="fa fa-check"></i>` : html`<i class="fa fa-copy"></i>`}
                    </button>
                </div>
                ${this._error ? html`<span class="error">${this._error}</span>` : ''}
                ${
                    !this._error && activeItems.length === 0 && !this._loading
                        ? html`<span class="status">No items available.</span>`
                        : ''
                }
            </div>
        `;
    }

    private _onValueChanged(e: CustomEvent<{ value: string }>) {
        const newValue = e.detail.value;
        if (newValue === this.value) return;
        this.value = newValue;
        this.dispatchEvent(
            new CustomEvent('value-changed', {
                detail: { value: newValue },
                bubbles: true,
                composed: true,
            }),
        );
    }
}
