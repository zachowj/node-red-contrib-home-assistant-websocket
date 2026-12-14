import '../HaSelector/HaAreaSelector.js';
import '../HaSelector/HaDeviceSelector.js';
import '../HaSelector/HaEntitySelector.js';
import '../HaSelector/HaFloorSelector.js';
import '../HaSelector/HaLabelSelector.js';
import '../NREditableList/NREditableList.js';
import './HaEntityMatches.js';

import { css, LitElement, nothing, PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { html, literal } from 'lit/static-html.js';

import { getHaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import { ValueElementMixin } from '../../utils/value-element.js';

const PICKERS = {
    entity: literal`ha-ws-entity-selector`,
    device: literal`ha-ws-device-selector`,
    area: literal`ha-ws-area-selector`,
    floor: literal`ha-ws-floor-selector`,
    label: literal`ha-ws-label-selector`,
};

/** The kinds of entry that are text matched against entity ids. */
type MatchType = 'substring' | 'regex';
export type TargetType = keyof typeof PICKERS | MatchType;

const TARGET_TYPES: readonly TargetType[] = [
    ...(Object.keys(PICKERS) as (keyof typeof PICKERS)[]),
    'substring',
    'regex',
];

const isTargetType = (type: string): type is TargetType =>
    (TARGET_TYPES as readonly string[]).includes(type);

/** A node's targets as it stores them: ids or text, by kind. */
export type Targets = Partial<Record<TargetType, string[]>>;

/** One row of the list: the id picked, or the text to match. */
interface Row {
    type: TargetType;
    text: string;
}

/**
 * What a node saves of a target list's `value`: each of the `types` it offers,
 * without blanks or repeats. For the node editor's `oneditsave`.
 */
export function cleanTargets(value: Targets, types: TargetType[]): Targets {
    return Object.fromEntries(
        types.map((type) => [
            type,
            [...new Set((value[type] ?? []).filter((id) => id !== ''))],
        ]),
    );
}

/** The ids a substring or regex entry matches; a broken regex matches none. */
function matching(ids: string[], type: MatchType, text: string): string[] {
    if (type === 'substring') return ids.filter((id) => id.includes(text));
    try {
        const regex = new RegExp(text);
        return ids.filter((id) => regex.test(id));
    } catch {
        return [];
    }
}

/**
 * A node's targets: entities, devices, areas, floors and labels picked from the
 * server given as `server-id`, and substrings or regexes matched against entity
 * ids, with a preview of what they match.
 *
 * `value` is the stored object of arrays by kind, read and written by the node
 * editor. It reads back as set until the user edits; after that it has an array
 * for each of `types`, with blank and repeated entries still in it: see
 * `cleanTargets`. Rows show in the order of `value`'s keys, and new rows at the
 * end.
 *
 * Fires `change` `{value}` with the new object, on user input only.
 *
 * Tag: `<ha-ws-target-list>`
 */
export class HaTargetList extends ValueElementMixin<typeof LitElement, unknown>(
    LitElement,
) {
    declare value: Targets;

    @property() label = '';
    /** The kinds of entry offered, in the order of their add buttons. */
    @property({ attribute: false }) types: TargetType[] = [...TARGET_TYPES];

    /** The server config whose data the rows offer and match. */
    @property({ attribute: 'server-id' }) serverId = '';

    /** Optional allowed ids per kind, without changing selected values. */
    @property({ attribute: false }) allowedIds?: Partial<
        Record<TargetType, readonly string[]>
    >;

    /** Sorted, for the previews; `undefined` until the server's data arrives. */
    @state() private _entityIds?: string[];

    private _rows: Row[] = [];
    /** The `value` that `_rows` belongs to. */
    private _rowsFor?: Targets;
    private _unsubscribe?: () => void;
    /** The rows whose matches are shown. */
    private _openPreviews = new WeakSet<Row>();

    constructor() {
        super();
        // a value set before the element was defined is already in place
        if (!this.value) this.value = {};
    }

    static styles = css`
        :host {
            display: block;
            /* The space other rows leave below them */
            margin-bottom: 12px;
        }

        /* Level with the row's field, below its label: a row grows downwards
           with its matches. 20px of label, 4px of gap, and half of what the
           24px button leaves of the 34px field. */
        ha-ws-editable-list {
            --nrwc-list-button-align: flex-start;
            --nrwc-list-button-offset: 29px;
        }
    `;

    override connectedCallback() {
        super.connectedCallback();
        this._subscribe();
    }

    override disconnectedCallback() {
        super.disconnectedCallback();
        this._unsubscribe?.();
        this._unsubscribe = undefined;
    }

    protected override willUpdate(changed: PropertyValues) {
        if (changed.has('serverId') && this.isConnected) this._subscribe();
        this._syncRows();
    }

    private _subscribe() {
        this._unsubscribe?.();
        this._unsubscribe = this.serverId
            ? getHaDataSource()?.subscribe(
                  this.serverId,
                  'entities',
                  this._load,
              )
            : undefined;
        this._load();
    }

    private _load = () => {
        const entities = this.serverId
            ? getHaDataSource()?.get(this.serverId, 'entities')
            : undefined;
        const ids = entities && Object.keys(entities).sort();
        // most pushes change states, not which entities there are
        if (ids?.join() !== this._entityIds?.join()) this._entityIds = ids;
    };

    private _syncRows() {
        if (this.value === this._rowsFor) return;
        this._rowsFor = this.value;
        this._rows = Object.entries(this.value ?? {}).flatMap(([type, ids]) =>
            isTargetType(type) && Array.isArray(ids)
                ? ids.map((text) => ({ type, text }))
                : [],
        );
    }

    private _onChange(event: CustomEvent<{ value: Row[] }>) {
        // ours carries the grouped value, not the rows
        event.stopPropagation();
        this._rows = event.detail.value;
        const value: Targets = { ...this.value };
        for (const type of TARGET_TYPES) {
            if (this.types.includes(type) || type in value) value[type] = [];
        }
        for (const { type, text } of this._rows)
            (value[type] ??= []).push(text);
        this._rowsFor = value;
        this.value = value;
        this.dispatchEvent(
            new CustomEvent('change', {
                detail: { value },
                bubbles: true,
                composed: true,
            }),
        );
    }

    // The list's rows are in its shadow root, so row styles are inline
    private _renderRow(row: Row, update: (row: Row) => void) {
        const { type, text } = row;
        const kind = t(`targets.kind.${type}`);
        if (type !== 'substring' && type !== 'regex') {
            const tag = PICKERS[type];
            // eslint-plugin-lit doesn't know static tags
            /* eslint-disable lit/binding-positions, lit/no-invalid-html */
            return html`<${tag}
                stacked
                style="margin: 0"
                server-id=${this.serverId}
                label=${kind}
                .value=${text}
                .allowedIds=${this.allowedIds?.[type]}
                @value-changed=${({ detail }: CustomEvent) =>
                    update({ type, text: detail.value })}
            ></${tag}>`;
            /* eslint-enable lit/binding-positions, lit/no-invalid-html */
        }
        return html`<div>
            <label style="display: flex; flex-direction: column; gap: 4px"
                ><span
                    style="line-height: 20px; color: var(--nrwc-text-color-placeholder, var(--red-ui-secondary-text-color, #888)); font-size: 11px; font-weight: 500"
                    >${kind}</span
                ><input
                    type="text"
                    spellcheck="false"
                    .value=${text}
                    @input=${(e: Event) => {
                        const next = {
                            type,
                            text: (e.target as HTMLInputElement).value,
                        };
                        if (this._openPreviews.has(row)) {
                            this._openPreviews.add(next);
                        }
                        update(next);
                    }}
            /></label>
            ${text === '' ? nothing : this._renderPreview(row, type)}
        </div>`;
    }

    /** The matches are listed only while open: there can be thousands. */
    private _renderPreview(row: Row, type: MatchType) {
        const style = 'margin-top: 3px; font-size: 12px';
        if (!this._entityIds) {
            return html`<div style=${style}>${t('picker.noData')}</div>`;
        }
        const matches = matching(this._entityIds, type, row.text);
        return html`<details
            style=${style}
            @toggle=${(e: Event) => {
                const { open } = e.target as HTMLDetailsElement;
                if (open === this._openPreviews.has(row)) return;
                if (open) this._openPreviews.add(row);
                else this._openPreviews.delete(row);
                // a new `renderItem` renders the row again
                this.requestUpdate();
            }}
        >
            <summary style="cursor: pointer">
                ${t('targets.matches', { count: matches.length })}
            </summary>
            ${
                matches.length === 0
                    ? html`<div>${t('targets.noMatches')}</div>`
                    : this._openPreviews.has(row)
                      ? html`<ha-ws-entity-matches
                            server-id=${this.serverId}
                            .ids=${matches}
                        ></ha-ws-entity-matches>`
                      : nothing
            }
        </details>`;
    }

    override render() {
        // `renderItem` is a new function on each render so that the rows follow
        // the server and its data.
        return html`<ha-ws-editable-list
            label=${this.label}
            .value=${this._rows}
            .addButtons=${this.types.map((type) => ({
                label: t(`targets.add.${type}`),
                createItem: (): Row => ({ type, text: '' }),
            }))}
            .renderItem=${(
                row: Row,
                _index: number,
                update: (row: Row) => void,
            ) => this._renderRow(row, update)}
            @change=${this._onChange}
        ></ha-ws-editable-list>`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-target-list': HaTargetList;
    }
}

defineElement('ha-ws-target-list', HaTargetList);
