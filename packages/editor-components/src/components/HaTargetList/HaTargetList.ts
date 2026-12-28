import '../HaSelector/HaAreaSelector.js';
import '../HaSelector/HaDeviceSelector.js';
import '../HaSelector/HaEntitySelector.js';
import '../HaSelector/HaFloorSelector.js';
import '../HaSelector/HaLabelSelector.js';
import '../NREditableList/NREditableList.js';
import './HaMatchPreview.js';

import { css, LitElement } from 'lit';
import { property } from 'lit/decorators.js';
import { html, literal } from 'lit/static-html.js';

import { defineElement } from '../../utils/define-element.js';
import { t } from '../../utils/translate.js';
import { ValueElementMixin } from '../../utils/value-element.js';
import type { AddButton, AddMenu } from '../NREditableList/NREditableList.js';
import type { MatchType } from './HaMatchPreview.js';

const PICKERS = {
    entity: literal`ha-ws-entity-selector`,
    device: literal`ha-ws-device-selector`,
    area: literal`ha-ws-area-selector`,
    floor: literal`ha-ws-floor-selector`,
    label: literal`ha-ws-label-selector`,
};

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

const newRow = (type: TargetType): Row => ({ type, text: '' });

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

    /**
     * One Add button that opens a menu of the kinds still available, instead
     * of one button per kind. A kind whose `allowedIds` is empty is left out.
     */
    @property({ type: Boolean, attribute: 'add-menu' }) addMenu = false;
    /** Optional allowed ids per kind, without changing selected values. */
    @property({ attribute: false }) allowedIds?: Partial<
        Record<TargetType, readonly string[]>
    >;

    private _rows: Row[] = [];
    /** The `value` that `_rows` belongs to. */
    private _rowsFor?: Targets;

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

        /* Rows are kept short: a tight label over each field. The buttons sit
           level with the field, as a row grows downwards with its matches:
           14px of label, 2px of gap, and half of what the 24px button leaves
           of the 34px field. */
        ha-ws-editable-list {
            --nrwc-list-button-align: flex-start;
            --nrwc-list-button-offset: 21px;
            --nrwc-list-row-padding: 3px 6px 6px;
            --nrwc-stacked-label-line-height: 14px;
            --nrwc-stacked-label-gap: 2px;
        }
    `;

    protected override willUpdate() {
        this._syncRows();
    }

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
        const kind = t(`common.kind.${type}`);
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
            <label
                style="display: flex; flex-direction: column; gap: var(--nrwc-stacked-label-gap)"
                ><span
                    style="line-height: var(--nrwc-stacked-label-line-height); color: var(--nrwc-text-color-placeholder, var(--red-ui-secondary-text-color, #888)); font-size: 11px; font-weight: 500"
                    >${kind}</span
                ><input
                    type="text"
                    spellcheck="false"
                    .value=${text}
                    @input=${(e: Event) =>
                        update({
                            type,
                            text: (e.target as HTMLInputElement).value,
                        })}
            /></label>
            <ha-ws-match-preview
                .serverId=${this.serverId}
                match-type=${type}
                .text=${text}
            ></ha-ws-match-preview>
        </div>`;
    }

    /** The kinds the node offers that the action leaves ids to pick. */
    private _availableTypes(): TargetType[] {
        return this.types.filter(
            (type) => this.allowedIds?.[type]?.length !== 0,
        );
    }

    private _addControls(): {
        addButtons?: AddButton<Row>[];
        addMenu?: AddMenu<Row>;
    } {
        const kinds = this.addMenu ? this._availableTypes() : this.types;
        // one kind left is its own button; none, a disabled menu button
        if (!this.addMenu || kinds.length === 1) {
            return {
                addButtons: kinds.map((type) => ({
                    label: t(`common.addKind.${type}`),
                    createItem: (): Row => newRow(type),
                })),
            };
        }
        return {
            addMenu: {
                label: t('targets.addMenu'),
                emptyTitle: t('targets.menuEmpty'),
                items: kinds.map((type) => ({
                    value: type,
                    label: t(`common.kind.${type}`),
                })),
                createItem: (type: string): Row => newRow(type as TargetType),
            },
        };
    }

    override render() {
        // `renderItem` is a new function on each render so that the rows follow
        // the server and its data.
        const controls = this._addControls();
        return html`<ha-ws-editable-list
            label=${this.label}
            .value=${this._rows}
            .addButtons=${controls.addButtons}
            .addMenu=${controls.addMenu}
            .focusNewRow=${this.addMenu}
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
