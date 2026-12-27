import { css, html, LitElement, nothing, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { repeat } from 'lit/directives/repeat.js';

import { defineElement } from '../../utils/define-element.js';

export interface ConfigListItem {
    id: string;
    name: string;
    /** How many nodes use it */
    count: number;
    /** What the list can be filtered by */
    type?: string;
}

/**
 * Config nodes with how many nodes use each, in the order given. When they
 * have more than one `type`, a select above them filters by it. The filter
 * stays when `items` changes, until no item has its type, and the select stays
 * with it.
 *
 * Tag: `<ha-ws-config-list>`
 *
 * @fires config-edit - `{id}` when a name is pressed
 * @fires config-search - `{id}` when a count is pressed
 */
export class HaConfigList extends LitElement {
    static override styles = css`
        :host {
            display: block;
            color: var(--nrwc-text-color, #555);
            font-family: var(
                --nrwc-font-family,
                'Helvetica Neue',
                Arial,
                Helvetica,
                sans-serif
            );
            font-size: 12px;
        }

        .filter {
            display: flex;
            justify-content: center;
            padding: 10px;
        }

        select {
            box-sizing: border-box;
            width: 100%;
            max-width: 242px;
            height: 34px;
            padding: 0 8px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 4px;
            background: var(--nrwc-input-background, #fff);
            color: inherit;
            cursor: pointer;
            font: inherit;
            font-size: var(--nrwc-font-size, 14px);
        }

        ul {
            margin: 0;
            padding: 0;
            list-style: none;
        }

        li {
            display: flex;
            margin-left: 2px;
            padding-bottom: 1px;
        }

        li:nth-child(even) {
            background: var(--nrwc-input-background-disabled, #f5f5f5);
        }

        button {
            box-sizing: border-box;
            height: 28px;
            margin: 0;
            padding: 0 10px;
            border: 0;
            background: none;
            color: inherit;
            cursor: pointer;
            font: inherit;
        }

        .name {
            flex: 1;
            min-width: 0;
            overflow: hidden;
            text-align: start;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .count {
            flex: none;
            min-width: calc(3ch + 26px);
            background: var(--nrwc-count-background, rgba(0, 0, 0, 0.05));
            color: var(--nrwc-count-color, #888);
        }

        select:focus-visible,
        button:focus-visible {
            outline: 2px solid var(--nrwc-focus-ring-color, #5596e6);
            outline-offset: -2px;
        }
    `;

    @property({ attribute: false }) items: readonly ConfigListItem[] = [];

    /** Names the filter, already translated. */
    @property({ attribute: 'filter-label' }) filterLabel = '';

    /** What pressing a count does, already translated. */
    @property({ attribute: 'search-label' }) searchLabel = '';

    /** The type to show; all of them when empty */
    @state() private _type = '';

    private _types: string[] = [];

    protected override willUpdate(changed: PropertyValues<this>): void {
        if (!changed.has('items')) return;
        const types = new Set(this.items.map(({ type }) => type ?? ''));
        types.delete('');
        this._types = [...types].sort();
        if (!types.has(this._type)) this._type = '';
    }

    private _fire(name: 'config-edit' | 'config-search', id: string): void {
        this.dispatchEvent(
            new CustomEvent<{ id: string }>(name, {
                detail: { id },
                bubbles: true,
                composed: true,
            }),
        );
    }

    private _renderFilter() {
        return html`<div class="filter">
            <select
                aria-label=${this.filterLabel}
                @change=${(e: Event) => {
                    this._type = (e.target as HTMLSelectElement).value;
                }}
            >
                ${['', ...this._types].map(
                    (type) =>
                        html`<option
                            value=${type}
                            .selected=${live(type === this._type)}
                        >
                            ${type}
                        </option>`,
                )}
            </select>
        </div>`;
    }

    override render() {
        const items = this._type
            ? this.items.filter(({ type }) => type === this._type)
            : this.items;
        // While a filter is set, the select is the way back to all configs
        const canFilter = this._types.length > 1 || this._type !== '';
        return html`${canFilter ? this._renderFilter() : nothing}
            <ul>
                ${repeat(
                    items,
                    ({ id }) => id,
                    ({ id, name, count }) =>
                        html`<li>
                            <button
                                type="button"
                                class="name"
                                title=${name}
                                aria-label=${name}
                                @click=${() => this._fire('config-edit', id)}
                            >
                                ${name}
                            </button>
                            <button
                                type="button"
                                class="count"
                                title=${this.searchLabel}
                                aria-label="${this.searchLabel} (${count}): ${name}"
                                @click=${() => this._fire('config-search', id)}
                            >
                                ${count}
                            </button>
                        </li>`,
                )}
            </ul>`;
    }
}

defineElement('ha-ws-config-list', HaConfigList);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-config-list': HaConfigList;
    }
}
