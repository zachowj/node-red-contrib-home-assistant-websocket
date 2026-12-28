import '../NRCombobox/NRCombobox.js';

import { css, html, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';

import { getHaDataSource } from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { filterItems } from '../../utils/filter-items.js';
import { t } from '../../utils/translate.js';
import { ValueElementMixin } from '../../utils/value-element.js';
import { errorBorderColor, formRowStyles } from '../FormRow/form-row-styles.js';
import { FormRow } from '../FormRow/FormRow.js';
import type { ComboboxSearch } from '../NRCombobox/NRCombobox.js';
import type { ListboxItem } from '../NRListbox/NRListbox.js';

/**
 * A form row for an entity property path (`state`, `attributes.brightness`):
 * the inline combobox, with its keys, suggesting paths. Any typed path is
 * accepted, and it commits as `ha-ws-combobox` does.
 *
 * The suggestions are those of the registered `HaDataSource` for `server-id`,
 * of the entity `entity-id` or else of every entity, and change with its data.
 * A static list can be given as `items` instead.
 *
 * Tag: `<ha-ws-property-combobox>`
 *
 * @fires value-changed - `{value}` when the user commits another path
 * @fires change - after it, for Node-RED's validation
 */
export class HaPropertyCombobox extends ValueElementMixin(FormRow) {
    static override shadowRootOptions: ShadowRootInit = {
        ...FormRow.shadowRootOptions,
        delegatesFocus: true,
    };

    static override styles = [
        formRowStyles,
        css`
            ha-ws-combobox {
                box-sizing: border-box;
                height: 34px;
                border: 1px solid
                    var(
                        --nrwc-border-color,
                        var(--red-ui-form-input-border-color, #ccc)
                    );
                border-radius: 4px;
                background: var(
                    --nrwc-input-background,
                    var(--red-ui-form-input-background, #fff)
                );
            }

            ha-ws-combobox:focus-within {
                border-color: var(
                    --nrwc-focus-ring-color,
                    var(
                        --red-ui-form-input-focus-color,
                        rgba(85, 150, 230, 0.8)
                    )
                );
            }

            ha-ws-combobox[aria-invalid='true'],
            :host(.input-error) ha-ws-combobox {
                border-color: ${errorBorderColor};
            }

            ha-ws-combobox[disabled] {
                opacity: 0.6;
            }
        `,
    ];

    /** The server config whose entities the paths come from. */
    @property({ attribute: 'server-id' }) serverId = '';

    /** Suggest the paths of this entity only; unknown or empty, of all. */
    @property({ attribute: 'entity-id' }) entityId = '';

    /**
     * A static list, suggested instead of the server's paths: values, or items
     * with a label of their own.
     */
    @property({ type: Array }) items?: (string | ListboxItem)[];

    /** Suggest every path once under each, such as `new_state.`. */
    @property({ type: Array }) prefixes?: string[];

    @property() placeholder = '';
    @property({ type: Boolean, reflect: true }) disabled = false;

    private _unsubscribe?: () => void;
    // another function refills the combobox's open list
    private _search = this._newSearch();

    override connectedCallback(): void {
        super.connectedCallback();
        this._subscribe();
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._unsubscribe?.();
        this._unsubscribe = undefined;
    }

    protected override willUpdate(changed: PropertyValues): void {
        if (changed.has('serverId') && this.isConnected) this._subscribe();
        const sources = ['serverId', 'entityId', 'items', 'prefixes'] as const;
        if (sources.some((name) => changed.has(name))) {
            this._search = this._newSearch();
        }
    }

    private _subscribe(): void {
        this._unsubscribe?.();
        this._unsubscribe = this.serverId
            ? getHaDataSource()?.subscribe(this.serverId, 'entities', () =>
                  this._refill(),
              )
            : undefined;
        // data may have arrived while nobody was listening
        this._refill();
    }

    /** The server's data changed: the list is out of date. */
    private _refill(): void {
        this._search = this._newSearch();
        this.requestUpdate();
    }

    private _newSearch(): ComboboxSearch {
        // the paths are built only when the list is filled
        return (query) => {
            const items: ListboxItem[] = (
                this.items ??
                getHaDataSource()?.properties(this.serverId, this.entityId) ??
                []
            ).map((item) =>
                typeof item === 'string' ? { value: item, label: item } : item,
            );
            const offered = this.prefixes
                ? this.prefixes.flatMap((prefix) =>
                      items.map((item) => ({
                          ...item,
                          value: `${prefix}${item.value}`,
                          label: `${prefix}${item.label}`,
                      })),
                  )
                : items;
            return filterItems(offered, query, { byId: false });
        };
    }

    /** Says so when a static list has nothing to suggest. */
    private get _emptyText(): string {
        return this.items?.length === 0 ? t('picker.empty') : '';
    }

    /**
     * Whether there is a list to open. A server's list is not built until it
     * is opened, so it counts as there; an empty static list, or neither a list
     * nor a server, does not.
     */
    private get _hasSuggestions(): boolean {
        return this.items ? this.items.length > 0 : !!this.serverId;
    }

    /** The value of the one item with the typed text as its label. */
    private _resolve = (text: string): string => {
        const items = (this.items ?? []).filter(
            (item) => typeof item !== 'string',
        );
        if (items.some((item) => item.value === text)) return text;
        const typed = text.trim().toLowerCase();
        const matches = items.filter(
            ({ label, value }) =>
                label !== value && label.toLowerCase() === typed,
        );
        return matches.length === 1 ? matches[0].value : text;
    };

    private _onValueChanged(e: CustomEvent<{ value: string }>): void {
        e.stopPropagation();
        this.value = e.detail.value;
        this.emitValueChanged(this.value);
        this.dispatchEvent(new Event('change', { bubbles: true }));
    }

    protected renderControl() {
        const empty = this._emptyText;
        // ids can't reach into the combobox, so it is told the texts.
        // The empty notice replaces the placeholder.
        const description = [this.error, this.helper, empty]
            .filter(Boolean)
            .join(' ');
        return html`<ha-ws-combobox
            id="control"
            .label=${this.label}
            .description=${description}
            .value=${this.value}
            .search=${this._search}
            .resolve=${this._resolve}
            .unfiltered=${!!this.items}
            .invalid=${!!this.error}
            .required=${this.required}
            .chevron=${this._hasSuggestions}
            placeholder=${empty || this.placeholder}
            aria-invalid=${this.invalid}
            ?disabled=${this.disabled}
            @value-changed=${this._onValueChanged}
        ></ha-ws-combobox>`;
    }
}

defineElement('ha-ws-property-combobox', HaPropertyCombobox);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-property-combobox': HaPropertyCombobox;
    }
}
