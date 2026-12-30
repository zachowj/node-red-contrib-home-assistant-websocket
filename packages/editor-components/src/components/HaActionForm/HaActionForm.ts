import '../HaDialog/HaActionImportDialog.js';
import '../HaFieldForm/HaFieldForm.js';
import '../HaSelector/HaActionSelector.js';
import '../HaTargetList/HaTargetList.js';

import { css, html, LitElement, type PropertyValues } from 'lit';
import { property, state } from 'lit/decorators.js';
import { unsafeSVG } from 'lit/directives/unsafe-svg.js';

import {
    getHaDataSource,
    type HaDataKind,
    type HaDataMap,
    type HaDataSource,
    type HaService,
} from '../../data/ha-data-source.js';
import { defineElement } from '../../utils/define-element.js';
import { FA_ICONS } from '../../utils/fa-icons.js';
import type { FieldLabels, Translations } from '../../utils/field-labels.js';
import type { FieldProblem } from '../../utils/field-problems.js';
import type { FieldSection, FieldValue } from '../../utils/field-schema.js';
import { openDialog } from '../../utils/open-dialog.js';
import { t } from '../../utils/translate.js';
import { upgradeProperties } from '../../utils/value-element.js';
import type { NRCheckbox } from '../FormRow/NRCheckbox.js';
import { dialogButtonStyles } from '../HaDialog/dialog-button-styles.js';
import type {
    ActionImportCall,
    ActionImportError,
} from '../HaDialog/HaActionImportDialog.js';
import {
    cleanTargets,
    type Targets,
    type TargetType,
} from '../HaTargetList/HaTargetList.js';
import type { NRTypedInput } from '../NRTypedInput/NRTypedInput.js';
import type { ActionConvertStop, HaActionConvert } from './HaActionConvert.js';
import { smallButtonStyles } from './small-button-styles.js';

/** The kinds of target an action takes, in the order the list offers them. */
const TARGET_TYPES: TargetType[] = [
    'entity',
    'device',
    'area',
    'floor',
    'label',
];

/** What the offered targets are filtered from, and fixed ones stand for. */
const TARGET_DATA = [
    'entities',
    'entityRegistry',
    'devices',
    'areas',
    'floors',
    'labels',
] as const satisfies readonly HaDataKind[];

/** `domain.service`, split. */
export interface ActionFormName {
    domain: string;
    service: string;
}

/** The server's data that the targets are expanded and filtered from. */
export interface ActionFormRegistries {
    entities: HaDataMap['entities'][string][];
    entityRegistry: HaDataMap['entityRegistry'];
    devices: HaDataMap['devices'];
    areas: HaDataMap['areas'];
    floors: HaDataMap['floors'];
    labels: HaDataMap['labels'];
}

/** What the form holds: the value and what its light-DOM controls say. */
export interface ActionFormCurrent {
    action: string;
    targets: Targets;
    fields: FieldValue;
    data: string;
}

/** What the form holds, and what is known about its server. */
export interface ActionFormInputs extends ActionFormCurrent {
    /**
     * Whether the target row stays when the action takes no targets: there were
     * some at the last action or server change, or at a services push since.
     */
    keepTargetRow: boolean;
    dataType: string;
    /** The node renders its data with `<%` and `%>`. */
    altTags: boolean;
    services: HaDataMap['services'];
    registries: ActionFormRegistries;
}

/** What the form shows. */
export interface ActionFormView {
    /** The action's fields; empty when it has none or isn't known. */
    schema: FieldSection[];
    /** The server's description of the action; `undefined` when not known. */
    service: HaService | undefined;
    targetRowShown: boolean;
    /** The targets to offer; `undefined` offers them all. */
    allowedIds: Partial<Record<TargetType, readonly string[]>> | undefined;
    /** The entities the fixed targets stand for. */
    entityIds: string[];
    /** Whether `entityIds` is all the action acts on, to filter fields by. */
    targetsFixed: boolean;
    /** The keys that Data sets. */
    dataKeys: string[];
    convert: {
        shown: boolean;
        enabled: boolean;
        reason?: ActionConvertStop;
    };
}

/** A pasted action step, as the form takes it on. */
export interface ActionFormImport extends ActionImportCall {
    action: string;
    targets: Targets;
    fields: FieldValue;
    data: Record<string, unknown>;
}

type FetchTranslations = (
    category: string,
    domains: string[],
) => Promise<Translations>;

/** The owner's rules for an action: what `ha-ws-action-form` can't know. */
export interface ActionFormLogic {
    /** Everything the form shows. The same inputs give the same view. */
    view(inputs: ActionFormInputs): ActionFormView;
    /** The targets and fields to hold once the user picks `action`. */
    pick(
        action: string,
        current: { targets: Targets; fields: FieldValue },
        services: HaDataMap['services'],
    ): { targets: Targets; fields: FieldValue };
    /** The fields and Data to hold once Data is converted to fields. */
    convert(
        inputs: ActionFormInputs,
    ): { ok: true; fields: FieldValue; data: string } | { ok: false };
    /** Reads a pasted step; `jsonata` says that Data must stay as it is. */
    parse(
        text: string,
        services: HaDataMap['services'],
        options: { jsonata: boolean },
    ):
        | { ok: true; call: ActionFormImport }
        | { ok: false; error: ActionImportError };
    /** Whether an import would replace work. */
    replaces(current: ActionFormCurrent): boolean;
    parseName(action: string): ActionFormName;
    /** Loads field labels; only the latest request's are applied. */
    createLabelLoader(fetch: FetchTranslations): {
        load(
            schema: FieldSection[],
            name: ActionFormName,
            apply: (labels: FieldLabels | undefined) => void,
        ): void;
        cancel(): void;
    };
    /** The translated description, or `undefined` to keep the server's. */
    description(
        fetch: FetchTranslations,
        name: ActionFormName,
        placeholders?: Record<string, unknown>,
    ): Promise<string | undefined>;
}

export interface ActionFormValue {
    action: string;
    /** Each kind of target, without blanks or repeats. */
    targets: Targets;
    fields: FieldValue;
}

/** `next`, unless `previous` holds the same, so that nothing renders again. */
const keep = <T>(previous: T | undefined, next: T): T =>
    previous !== undefined && JSON.stringify(previous) === JSON.stringify(next)
        ? previous
        : next;

/**
 * The part of an action node's editor that follows its action: the import
 * button, the action picker with its description and documentation link, the
 * targets and the field form. Set `logic`, the node's rules, `value`, and
 * `server-id`.
 *
 * The rest of what the node edits stays in the form's light DOM, where Node-RED
 * can fill it, in a `<details>` that the form opens when it holds Data or a
 * merge context, and folds when a conversion leaves it neither. The
 * form reads these children and shows the alternate tags for JSON Data only:
 *
 * - `[data-action-data]`: the Data typed input
 * - `[data-action-alt-tags]`: the alternate template tags checkbox
 * - `[data-action-merge-context]`: the merge context field
 * - `ha-ws-action-convert`: the convert button, under Data
 *
 * Tag: `<ha-ws-action-form>`
 *
 * @fires change - `{value}`, on user input only
 */
export class HaActionForm extends LitElement {
    static override styles = [
        smallButtonStyles,
        dialogButtonStyles,
        css`
            :host {
                display: block;
            }

            [hidden] {
                display: none !important;
            }

            /* the import button on its own line above the action picker */
            .import {
                display: flex;
                justify-content: flex-end;
                margin-bottom: 4px;
            }

            /* what the action does, under the picker and in line with its
               field; the text wraps to the left of a boxed "?" link to the
               documentation, which stays at the right edge like the picker's
               copy and clear buttons */
            .info {
                display: flex;
                align-items: flex-start;
                gap: 8px;
                margin: 4px 0 12px 104px;
            }

            .description {
                flex: 1 1 0;
                min-width: 0;
                padding-top: 2px;
                font-size: 0.85em;
                opacity: 0.8;
                overflow-wrap: anywhere;
            }

            .docs {
                display: inline-flex;
                flex: none;
                align-items: center;
                justify-content: center;
                box-sizing: border-box;
                width: 32px;
                height: 34px;
                margin-left: auto;
                border: 1px solid var(--nrwc-border-color, #ccc);
                border-radius: 4px;
                background: var(--nrwc-input-background, #fff);
                color: var(--nrwc-text-color-primary, #555);
                font-size: 16px;
                text-decoration: none;
            }

            .docs:hover {
                background: var(--nrwc-dialog-button-background-hover, #e6e6e6);
            }

            .docs:focus {
                outline: 1px solid var(--nrwc-focus-ring-color, #5596e6);
            }

            .docs:focus-visible {
                outline-offset: -1px;
            }

            .targets {
                margin-bottom: 12px;
            }
        `,
    ];

    /** The picker's label. */
    @property() label = '';

    @property({ attribute: 'targets-label' }) targetsLabel = '';

    /** The import dialog's names for Data and for closing it. */
    @property({ attribute: 'data-label' }) dataLabel = '';

    @property({ attribute: 'close-label' }) closeLabel = '';

    @property({ attribute: 'server-id' }) serverId = '';

    @property({ attribute: false }) logic?: ActionFormLogic;

    private _action = '';
    private _targets: Targets = {};
    private _fields: FieldValue = {};

    @state() private _view?: ActionFormView;
    @state() private _labels?: FieldLabels;
    @state() private _description = '';
    @state() private _docs?: { url: string; label: string };
    @state() private _broken = false;

    private _keepTargetRow = false;
    private _labelledFor = '';
    private _describedFor = '';
    private _labelLoader?: ReturnType<ActionFormLogic['createLabelLoader']>;
    /** The server whose changes are watched. */
    private _watched?: string;
    private _unsubscribe: (() => void)[] = [];
    private _openChecked = false;

    constructor() {
        super();
        upgradeProperties(this, 'value', 'logic', 'serverId');
    }

    get value(): ActionFormValue {
        return {
            action: this._action,
            targets: cleanTargets(this._targets, TARGET_TYPES),
            fields: this._fields,
        };
    }

    set value({ action, targets, fields }: ActionFormValue) {
        this._action = action;
        this._targets = targets;
        this._fields = fields;
        // as for a new server: looked at again in full
        this._watched = undefined;
        this.requestUpdate();
    }

    override connectedCallback(): void {
        super.connectedCallback();
        this.requestUpdate();
    }

    override disconnectedCallback(): void {
        super.disconnectedCallback();
        this._stopWatching();
        this._watched = undefined;
        this._labelLoader?.cancel();
        this._labelledFor = '';
    }

    protected override willUpdate(changed: PropertyValues<this>): void {
        if (!this.logic) return;
        if (changed.has('logic')) this._labelLoader = undefined;
        if (changed.has('logic') || this._watched !== this.serverId) {
            this._watch();
            this._openAdvanced();
            this._refreshForPick();
        }
    }

    private _source(): HaDataSource | undefined {
        return this.serverId ? getHaDataSource() : undefined;
    }

    private _stopWatching(): void {
        this._unsubscribe.forEach((stop) => stop());
        this._unsubscribe = [];
    }

    private _watch(): void {
        this._stopWatching();
        const { serverId } = this;
        this._watched = serverId;
        const source = this._source();
        if (!source) return;
        const services = () => {
            // the push may say that the action takes no targets, which must
            // not hide any added since the last pick
            this._keepTargetRow ||= this._holdsTargets();
            this._refresh();
        };
        this._unsubscribe = [
            source.subscribe(serverId, 'services', services),
            ...TARGET_DATA.map((kind) =>
                source.subscribe(serverId, kind, () => this._refresh()),
            ),
        ];
    }

    private _child<T extends Element = HTMLElement>(selector: string) {
        return this.querySelector<T & HTMLElement>(selector);
    }

    private get _data(): NRTypedInput | null {
        return this._child<NRTypedInput>('[data-action-data]');
    }

    private get _altTags(): NRCheckbox | null {
        return this._child<NRCheckbox>('[data-action-alt-tags]');
    }

    private get _details(): HTMLDetailsElement | null {
        return this._child<HTMLDetailsElement>('details');
    }

    /**
     * Whether the node uses an override. The alternate tags don't count: they
     * do nothing without Data.
     */
    private _usesOverrides(): boolean {
        const merge = this._child<HTMLInputElement>(
            '[data-action-merge-context]',
        );
        return Boolean(this._data?.value || merge?.value);
    }

    /** The overrides stay folded away until the node uses one. */
    private _openAdvanced(): void {
        const details = this._details;
        if (!details || this._openChecked) return;
        this._openChecked = true;
        details.open = this._usesOverrides();
    }

    private _services(): HaDataMap['services'] {
        return this._source()?.get(this.serverId, 'services') ?? {};
    }

    private _registries(): ActionFormRegistries {
        const source = this._source();
        const list = <K extends (typeof TARGET_DATA)[number]>(kind: K) =>
            (source?.get(this.serverId, kind) ?? []) as HaDataMap[K];
        return {
            entities: Object.values(
                source?.get(this.serverId, 'entities') ?? {},
            ),
            entityRegistry: list('entityRegistry'),
            devices: list('devices'),
            areas: list('areas'),
            floors: list('floors'),
            labels: list('labels'),
        };
    }

    private _heldTargets(): Targets {
        return cleanTargets(this._targets, TARGET_TYPES);
    }

    private _holdsTargets(): boolean {
        return Object.values(this._heldTargets()).some((ids) => ids.length > 0);
    }

    private _current(): ActionFormCurrent {
        return {
            action: this._action,
            targets: this._heldTargets(),
            fields: this._fields,
            data: String(this._data?.value ?? ''),
        };
    }

    private _inputs(): ActionFormInputs {
        return {
            ...this._current(),
            keepTargetRow: this._keepTargetRow,
            dataType: this._data?.type ?? '',
            altTags: Boolean(this._altTags?.checked),
            services: this._services(),
            registries: this._registries(),
        };
    }

    /** `_refresh`, once the action or the server is another one. */
    private _refreshForPick(): void {
        this._keepTargetRow = this._holdsTargets();
        this._refresh();
    }

    /** Brings all the form shows in line with what it holds. */
    private _refresh(): void {
        const { logic } = this;
        if (!logic) return;
        const inputs = this._inputs();
        const view = logic.view(inputs);
        const last = this._view;
        this._view = {
            ...view,
            schema: keep(last?.schema, view.schema),
            dataKeys: keep(last?.dataKeys, view.dataKeys),
            entityIds: keep(last?.entityIds, view.entityIds),
            allowedIds: keep(last?.allowedIds, view.allowedIds),
        };

        const convert = this._child<HaActionConvert>('ha-ws-action-convert');
        if (convert) {
            convert.hidden = !view.convert.shown;
            convert.disabled = !view.convert.enabled;
            convert.reason = view.convert.reason;
        }
        const altTags = this._altTags;
        if (altTags) {
            altTags.style.display = inputs.dataType === 'json' ? '' : 'none';
        }
        const name = logic.parseName(inputs.action);
        this._updateLabels(logic, this._view.schema, name);
        this._updateInfo(logic, name, view.service);
    }

    private _fetchTranslations(serverId: string): FetchTranslations {
        return async (category, domains) =>
            (await getHaDataSource()?.translations(
                serverId,
                category,
                domains,
            )) ?? {};
    }

    /** The form renders at once; translations swap in when they arrive. */
    private _updateLabels(
        logic: ActionFormLogic,
        schema: FieldSection[],
        name: ActionFormName,
    ): void {
        const { serverId } = this;
        const key =
            serverId && schema.length
                ? `${serverId}|${name.domain}.${name.service}`
                : '';
        if (key === this._labelledFor) return;
        this._labelledFor = key;
        this._labels = undefined;
        this._labelLoader ??= logic.createLabelLoader((category, domains) =>
            this._fetchTranslations(this.serverId)(category, domains),
        );
        if (!key) {
            this._labelLoader.cancel();
            return;
        }
        this._labelLoader.load(
            schema,
            name,
            (labels) => (this._labels = labels),
        );
    }

    private _updateInfo(
        logic: ActionFormLogic,
        name: ActionFormName,
        known?: HaService,
    ): void {
        const { serverId } = this;
        const action = `${name.domain}.${name.service}`;
        const key = known ? `${serverId}|${action}` : '';
        if (key === this._describedFor) return;
        this._describedFor = key;
        this._docs = undefined;
        // the untranslated text first; the translated one swaps in
        this._description = known?.description ?? '';
        if (!key) return;
        // the pick or the server may change while waiting
        const current = () => key === this._describedFor;
        logic
            .description(
                this._fetchTranslations(serverId),
                name,
                known?.description_placeholders,
            )
            .then((translated) => {
                if (current() && translated) this._description = translated;
            });
        getHaDataSource()
            ?.documentationUrl(serverId, name.domain)
            .then((url) => {
                if (!current() || !url) return;
                this._docs = {
                    url,
                    label: t('actionForm.documentation', { action }),
                };
            });
    }

    private _emitChange(): void {
        this.dispatchEvent(
            new CustomEvent<{ value: ActionFormValue }>('change', {
                detail: { value: this.value },
                bubbles: true,
                composed: true,
            }),
        );
    }

    private _onPick(e: CustomEvent<{ value: unknown }>): void {
        e.stopPropagation();
        if (!this.logic) return;
        this._action = String(e.detail.value ?? '');
        // only a user's pick prunes and fills; loading never emits this
        const picked = this.logic.pick(
            this._action,
            { targets: this._targets, fields: this._fields },
            this._services(),
        );
        this._targets = picked.targets;
        this._fields = picked.fields;
        this.requestUpdate();
        this._refreshForPick();
        this._emitChange();
    }

    private _onTargets(e: CustomEvent<{ value: Targets }>): void {
        e.stopPropagation();
        this._targets = e.detail.value;
        this.requestUpdate();
        this._refresh();
        this._emitChange();
    }

    private _onFields(e: CustomEvent<{ value: FieldValue }>): void {
        e.stopPropagation();
        this._fields = e.detail.value;
        this.requestUpdate();
        // what a field holds completes a media key that Data sets
        this._refresh();
        this._emitChange();
    }

    private _onValidity(e: CustomEvent<{ problems: FieldProblem[] }>): void {
        this._broken = e.detail.problems.some((p) => p.kind === 'expression');
    }

    /** Data is typed, its type changes, or the tags are ticked. */
    private _onChildChange(): void {
        this._refresh();
    }

    private _onConvert(e: Event): void {
        e.stopPropagation();
        const result = this.logic?.convert(this._inputs());
        const data = this._data;
        if (!result?.ok || !data) return;
        this._fields = result.fields;
        data.value = result.data;
        const details = this._details;
        if (details && !this._usesOverrides()) details.open = false;
        this.requestUpdate();
        this._refresh();
        this._emitChange();
    }

    private _applyImport(call: ActionFormImport): void {
        this._action = call.action;
        this._targets = { ...call.targets };
        this._fields = call.fields;
        const data = this._data;
        if (data && !call.summary.jsonata) {
            // the call's data replaces the old, as JSON for one to read
            data.type = 'json';
            data.value = Object.keys(call.data).length
                ? JSON.stringify(call.data, null, 2)
                : '';
        }
        this.requestUpdate();
        this._refreshForPick();
        this._emitChange();
    }

    private _openImport(): void {
        const dialog = document.createElement('ha-ws-action-import-dialog');
        dialog.labels = {
            targets: this.targetsLabel,
            data: this.dataLabel,
            close: this.closeLabel,
        };
        dialog.logic = {
            parse: (text) =>
                this.logic!.parse(text, this._services(), {
                    jsonata:
                        this._data?.type === 'jsonata' &&
                        String(this._data.value ?? '').trim() !== '',
                }),
            replaces: () => this.logic!.replaces(this._current()),
        };
        dialog.addEventListener('action-import', (event) =>
            this._applyImport(
                (event as CustomEvent<{ call: ActionFormImport }>).detail.call,
            ),
        );
        openDialog(dialog);
    }

    private _stop(e: Event): void {
        e.stopPropagation();
    }

    override render() {
        const view = this._view;
        return html`<div class="import">
                <button
                    type="button"
                    id="ha-action-import"
                    @click=${this._openImport}
                >
                    ${unsafeSVG(FA_ICONS.clipboard)}
                    <span>${t('actionImport.title')}</span>
                </button>
            </div>
            <ha-ws-action-selector
                id="ha-action"
                clearable
                label=${this.label}
                server-id=${this.serverId}
                .value=${this._action}
                @value-changed=${this._onPick}
            ></ha-ws-action-selector>
            <div
                id="ha-action-info"
                class="info"
                ?hidden=${!this._description && !this._docs}
            >
                <span id="ha-action-description" class="description"
                    >${this._description}</span
                >
                <a
                    id="ha-action-docs"
                    class="docs"
                    target="_blank"
                    rel="noopener noreferrer"
                    href=${this._docs?.url ?? ''}
                    title=${this._docs?.label ?? ''}
                    aria-label=${this._docs?.label ?? ''}
                    ?hidden=${!this._docs}
                    >${unsafeSVG(FA_ICONS.questionCircle)}</a
                >
            </div>
            <div class="targets" ?hidden=${!view?.targetRowShown}>
                <ha-ws-target-list
                    id="target-list"
                    add-menu
                    label=${this.targetsLabel}
                    server-id=${this.serverId}
                    .types=${TARGET_TYPES}
                    .value=${this._targets}
                    .allowedIds=${view?.allowedIds}
                    @change=${this._onTargets}
                    @value-changed=${this._stop}
                ></ha-ws-target-list>
            </div>
            <ha-ws-field-form
                id="action-fields"
                class=${this._broken ? 'input-error' : ''}
                server-id=${this.serverId}
                ?hidden=${!view?.schema.length}
                .value=${this._fields}
                .schema=${view?.schema ?? []}
                .labels=${this._labels}
                .dataKeys=${view?.dataKeys ?? []}
                .entityIds=${view?.entityIds ?? []}
                .targetsFixed=${view?.targetsFixed ?? false}
                @change=${this._onFields}
                @value-changed=${this._stop}
                @validity-change=${this._onValidity}
            ></ha-ws-field-form>
            <slot
                @change=${this._onChildChange}
                @action-convert=${this._onConvert}
            ></slot>`;
    }
}

defineElement('ha-ws-action-form', HaActionForm);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-action-form': HaActionForm;
    }
}
