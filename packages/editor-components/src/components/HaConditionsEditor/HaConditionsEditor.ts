import '../NRTypedInput/NRTypedInput.js';
import '../HaSelector/HaEntitySelector.js';

import { Overlay } from '@vaadin/overlay';
import { PositionMixin } from '@vaadin/overlay/src/vaadin-overlay-position-mixin.js';
import {
    css,
    html,
    LitElement,
    type PropertyValues,
    render as litRender,
    type TemplateResult,
} from 'lit';
import { property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { live } from 'lit/directives/live.js';
import { repeat } from 'lit/directives/repeat.js';
import Sortable from 'sortablejs';

import {
    type BaseCondition,
    cloneCondition,
    type ConditionNode,
    type ConditionPath,
    type ConditionValue,
    deleteConditionAtPath,
    ensureIds,
    generateId,
    getConditionAtPath,
    getLogicalGroupAtPath,
    insertConditionAfterPath,
    insertConditionAtPath,
    isLogicalCondition,
    type LogicalCondition,
    removeIds,
    updateConditionAtPath,
} from '../../utils/condition-utils.js';
import { defineElement } from '../../utils/define-element.js';
import type { HaSelectorItem } from '../HaSelector/HaRegistrySelector.js';

// Positioned overlay: base Overlay + PositionMixin so positionTarget works
defineElement(
    'ha-ws-positioned-overlay',
    class extends PositionMixin(Overlay) {},
);

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-positioned-overlay': InstanceType<
            ReturnType<typeof PositionMixin<typeof Overlay>>
        >;
    }
}

// Constants
const DEBOUNCE_DELAY = 300;

/** Minimal interface for the <ha-ws-positioned-overlay> element properties we use */
type VaadinOverlay = HTMLElement & {
    opened: boolean;
    positionTarget: HTMLElement | null;
    noVerticalOverlap: boolean;
    modeless: boolean;
    horizontalAlign: string;
    renderer: ((root: HTMLElement) => void) | undefined;
    requestContentUpdate(): void;
};

/** A select-dropdown field in a schema-driven condition type. */
export interface SelectFieldDef {
    type: 'select';
    key: 'property' | 'logic';
    label: string;
    options: { value: string; label: string }[];
    default?: string;
}

/** A TypedInput field in a schema-driven condition type. */
export interface TypedInputFieldDef {
    type: 'typed-input';
    /**
     * - 'entity'   → condition.entity (entity ID string)
     * - 'property' → condition.property + condition.propertyType
     * - 'value'    → condition.values[0]
     */
    key: 'entity' | 'property' | 'value';
    label: string;
    types: string[];
    default?: string;
    defaultType?: string;
}

/** A Vaadin combo-box field in a schema-driven condition type. */
export interface ComboboxFieldDef {
    type: 'combobox';
    key: 'entity';
    label: string;
    /** Optional list of pre-populated items shown in the dropdown. */
    items?: HaSelectorItem[];
    default?: string;
}

export type ConditionFieldDef =
    SelectFieldDef | TypedInputFieldDef | ComboboxFieldDef;

export interface ConditionType {
    value: string;
    label: string;
    /** Schema-driven fields — when present, used instead of legacy properties / logicOperators. */
    fields?: ConditionFieldDef[];
    /** @deprecated use fields instead */
    properties?: string[];
    /** @deprecated use fields instead */
    logicOperators?: string[];
}

const VALUE_TYPES = [
    { value: 'str', label: 'String' },
    { value: 'num', label: 'Number' },
    { value: 'bool', label: 'Boolean' },
    { value: 'json', label: 'JSON' },
    { value: 'jsonata', label: 'JSONata' },
    { value: 'msg', label: 'msg.' },
    { value: 'flow', label: 'flow.' },
    { value: 'global', label: 'global.' },
];

const LOGIC_OPERATORS = [
    { value: 'is', label: 'is' },
    { value: 'is_not', label: 'is not' },
    { value: 'gt', label: 'greater than' },
    { value: 'gte', label: 'greater than or equal' },
    { value: 'lt', label: 'less than' },
    { value: 'lte', label: 'less than or equal' },
    { value: 'between', label: 'between' },
    { value: 'in', label: 'in' },
    { value: 'not_in', label: 'not in' },
    { value: 'contains', label: 'contains' },
    { value: 'starts_with', label: 'starts with' },
    { value: 'ends_with', label: 'ends with' },
    { value: 'regex', label: 'regex' },
];

/**
 * Built-in condition types. Pass their keys to setConditionTypes(), e.g.
 *   editor.setConditionTypes(['entity', 'context'])
 */
export const BUILTIN_CONDITION_TYPES: Record<string, ConditionType> = {
    entity: {
        value: 'entity',
        label: 'Entity State',
        fields: [
            {
                type: 'combobox',
                key: 'entity',
                label: 'Entity',
            },
            {
                type: 'select',
                key: 'property',
                label: 'Property',
                options: [
                    { value: 'state', label: 'state' },
                    { value: 'entity_id', label: 'entity_id' },
                    { value: 'domain', label: 'domain' },
                    { value: 'attributes', label: 'attributes' },
                    { value: 'last_changed', label: 'last_changed' },
                    { value: 'last_updated', label: 'last_updated' },
                    { value: 'context', label: 'context' },
                ],
                default: 'state',
            },
            {
                type: 'select',
                key: 'logic',
                label: 'Logic',
                options: LOGIC_OPERATORS,
                default: 'is',
            },
            {
                type: 'typed-input',
                key: 'value',
                label: 'Value',
                types: [
                    'str',
                    'num',
                    'bool',
                    'msg',
                    'flow',
                    'global',
                    'jsonata',
                ],
                defaultType: 'str',
            },
        ],
    },
    context: {
        value: 'context',
        label: 'Context',
        fields: [
            {
                type: 'typed-input',
                key: 'property',
                label: 'Property',
                types: ['msg', 'flow', 'global'],
                defaultType: 'msg',
            },
            {
                type: 'select',
                key: 'logic',
                label: 'Logic',
                options: LOGIC_OPERATORS,
                default: 'is',
            },
            {
                type: 'typed-input',
                key: 'value',
                label: 'Value',
                types: [
                    'str',
                    'num',
                    'bool',
                    'json',
                    'jsonata',
                    're',
                    'msg',
                    'flow',
                    'global',
                ],
                defaultType: 'str',
            },
        ],
    },
};

export class HaConditionsEditor extends LitElement {
    // Shared clipboard across all instances for cross-component copy/paste
    private static _sharedClipboard: {
        condition: ConditionNode;
        action: 'copy' | 'cut';
    } | null = null;

    // Condition type registry — pre-seeded with built-ins; extensible via registerConditionType()
    private static _registry: Map<string, ConditionType> = new Map(
        Object.entries(BUILTIN_CONDITION_TYPES),
    );

    /** Register a custom condition type so it can be referenced by name in setConditionTypes(). */
    static registerConditionType(type: ConditionType): void {
        HaConditionsEditor._registry.set(type.value, type);
    }

    /** Register multiple custom condition types at once. */
    static registerConditionTypes(types: ConditionType[]): void {
        types.forEach((t) => HaConditionsEditor._registry.set(t.value, t));
    }

    /**
     * Resolve a mixed array of names / full objects to ConditionType objects.
     * Unknown names fall back to `{ value: name, label: name }`.
     */
    static resolveConditionTypes(
        types: (string | ConditionType)[],
    ): ConditionType[] {
        return types.map((t) =>
            typeof t === 'string'
                ? (HaConditionsEditor._registry.get(t) ?? {
                      value: t,
                      label: t,
                  })
                : t,
        );
    }

    @property({ type: Array }) conditionTypes: ConditionType[] = [];
    @property({ type: Object }) conditions?: ConditionNode;

    /** jQuery .val() compatibility — get/set conditions as an object. */
    get value(): ConditionNode | undefined {
        return this.conditions;
    }

    set value(v: ConditionNode | string | undefined) {
        if (typeof v === 'string') {
            try {
                this.conditions = v
                    ? (JSON.parse(v) as ConditionNode)
                    : undefined;
            } catch {
                // ignore invalid JSON
            }
        } else {
            this.conditions = v;
        }
    }

    @state() private _internalConditions: LogicalCondition;
    @state() private _openMenuPath: number[] | null = null;
    @state() private _addConditionPath: number[] | null = null;
    @state() private _clipboardVersion: number = 0; // Tracks clipboard changes for UI updates
    private _isInternalUpdate: boolean = false;
    private _emitChangeTimeout: number | null = null;
    private _sortableInstances: Map<string, Sortable> = new Map();

    static styles = css`
        /* ===== Base Styles ===== */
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

        .spacer {
            flex: 1;
        }

        .empty-state {
            padding: 20px;
            text-align: center;
            color: var(--nrwc-text-color-muted, #aaa);
            font-style: italic;
            pointer-events: none;
        }

        .actions {
            display: flex;
            gap: 8px;
            margin-bottom: 12px; /* provide space below the action buttons */
            padding-left: 8px;
            align-items: center;
        }

        /* ensure consistent spacing between action elements */
        .actions > * + * {
            margin-left: 8px;
        }

        /* ===== Logical Groups ===== */
        .logical-group {
            border: 2px solid var(--nrwc-border-color, #ccc);
            border-radius: 4px;
            margin: 8px 0;
            background: var(--nrwc-background, #fff);
        }

        /* Add indentation between nested logical groups to create clear visual spacing */
        .logical-group-body > .logical-group {
            margin-left: 8px;
            margin-right: 8px; /* ensure right-side spacing */
        }

        /* Deeper nesting - additional spacing */
        .logical-group-body
            > .logical-group
            > .logical-group-body
            > .logical-group {
            margin-left: 8px;
            margin-right: 8px; /* ensure right-side spacing */
        }

        .logical-group.and {
            border-color: var(--nrwc-border-color-success, #4b8400);
        }

        .logical-group.or {
            border-color: var(--nrwc-border-color-warning, #ffcf70);
        }

        .logical-group.not {
            border-color: var(--nrwc-border-color-error, #df2935);
        }

        .logical-group-header {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 4px;
            background: var(--nrwc-background-subtle, #f7f7f7);
            border-bottom: 1px solid var(--nrwc-border-color-subtle, #dddddd);
        }

        .logical-group-header select {
            padding: 0 8px;
            height: 34px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 3px;
            font-size: 13px;
            text-transform: uppercase;
            font-weight: 600;
            box-sizing: border-box;
        }

        .logical-group.and > .logical-group-header select {
            color: var(--nrwc-color-success, #3a3);
        }

        .logical-group.or > .logical-group-header select {
            color: var(--nrwc-color-warning, #cab200);
        }

        .logical-group.not > .logical-group-header select {
            color: var(--nrwc-text-color-error, #ad1625);
        }

        .logical-group-body {
            position: relative;
        }

        /* ===== Condition Rows ===== */
        .condition-row {
            display: flex;
            flex-direction: column;
            gap: 8px;
            padding: 8px;
            background: var(--nrwc-background-subtle, #f7f7f7);
            border: 1px solid var(--nrwc-border-color-subtle, #dddddd);
            border-radius: 3px;
            margin: 8px;
            min-width: 0;
            overflow: hidden;
        }

        .condition-row.recently-inserted,
        .logical-group.recently-inserted {
            animation: nr-insert 420ms ease forwards;
        }

        @keyframes nr-insert {
            from {
                opacity: 0;
                transform: translateY(-6px);
            }
            to {
                opacity: 1;
                transform: translateY(0);
            }
        }

        .condition-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
        }

        .condition-content {
            display: flex;
            flex-direction: column;
            gap: 8px;
            min-width: 0;
            width: 100%;
        }

        .condition-field {
            display: flex;
            flex-direction: column;
            gap: 4px;
            width: 100%;
            min-width: 0;
            overflow: hidden;
        }

        .condition-field label,
        .values-container > label {
            font-size: 11px;
            color: var(--nrwc-text-color-placeholder, #666);
            font-weight: 500;
        }

        .condition-field select,
        .condition-field input {
            padding: 0 8px;
            height: 36px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 3px;
            font-size: 13px;
            font-family: inherit;
            box-sizing: border-box;
            min-width: 0;
        }

        .condition-field input {
            width: 100%;
        }

        .condition-type-label {
            font-weight: 600;
            color: var(--nrwc-text-color-placeholder, #666);
            font-size: 12px;
            margin-bottom: 4px;
            text-transform: uppercase;
        }

        .values-container {
            display: flex;
            flex-direction: column;
            gap: 4px;
            width: 100%;
            min-width: 0;
            overflow: hidden;
        }

        .value-row {
            display: flex;
            align-items: center;
            gap: 6px;
            min-width: 0;
        }

        .value-row ha-ws-typed-input {
            flex: 1 1 0%;
            min-width: 0;
        }

        .value-row input {
            flex: 1;
            padding: 0 8px;
            height: 34px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 3px;
            font-size: 13px;
            box-sizing: border-box;
        }

        .value-row select {
            padding: 0 8px;
            height: 34px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 3px;
            font-size: 12px;
            min-width: 100px;
            box-sizing: border-box;
        }

        /* ===== Buttons ===== */
        .btn {
            padding: 6px 12px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 3px;
            background: var(--nrwc-button-background, #efefef);
            cursor: pointer;
            font-size: 13px;
            font-family: inherit;
            transition: all 0.2s;
        }

        .btn:hover {
            background: var(--nrwc-background-hover, #e6e6e6);
            border-color: var(--nrwc-border-color-strong, #bbbbbb);
        }

        .btn:active {
            background: var(--nrwc-background-inactive, #e0e0e0);
        }

        .btn-small {
            padding: 4px 8px;
            font-size: 12px;
        }

        .btn-danger {
            color: var(--nrwc-text-color-error, #ad1625);
            border-color: var(--nrwc-border-color-error, #df2935);
        }

        .btn-danger:hover {
            background: #fff0f0;
            border-color: var(--nrwc-text-color-error, #ad1625);
        }

        .btn-primary {
            background: var(--nrwc-action-background, #ad1625);
            color: var(--nrwc-action-color, #eee);
            border-color: var(--nrwc-action-background, #ad1625);
        }

        .btn-primary:hover {
            background: var(--nrwc-action-background-hover, #6e0a1e);
            border-color: var(--nrwc-action-background-hover, #6e0a1e);
        }

        .btn-icon {
            padding: 4px 8px;
            min-width: 28px;
        }

        /* Disabled button visuals */
        .btn[disabled],
        button[disabled] {
            opacity: 0.6;
            cursor: default;
            pointer-events: none;
        }

        /* ===== Drag and Drop ===== */
        .drag-handle {
            cursor: move;
            padding: 0 8px;
            color: var(--nrwc-text-color-placeholder, #666);
            display: flex;
            align-items: center;
            user-select: none;
            margin-right: 8px;
            transition: color 0.15s ease;
        }
        .drag-handle:hover {
            color: #000;
        }
        .drag-handle:active {
            cursor: grabbing;
        }

        /* ===== Sortable.js Drag & Drop ===== */
        .sortable-ghost {
            opacity: 0.4;
            background: var(--nrwc-background-inactive, #f0f0f0);
        }

        .sortable-chosen {
            background: #e3f2fd;
        }

        .sortable-drag {
            opacity: 0 !important;
        }

        /* second definition removed - consolidated above */

        /* ===== Menus ===== */
        .menu-button {
            position: relative;
            cursor: pointer;
            padding: 4px 8px;
            color: var(--nrwc-text-color-placeholder, #666);
            background: none;
            border: none;
            font-size: 16px;
            display: flex;
            align-items: center;
        }

        .menu-button:hover {
            background: var(--nrwc-background-hover, #e6e6e6);
            border-radius: 3px;
        }

        .context-menu {
            background: var(--nrwc-background, #fff);
            border: 1px solid var(--nrwc-border-color-strong, #bbbbbb);
            border-radius: 4px;
            box-shadow: 0 2px 8px var(--nrwc-shadow, rgba(0, 0, 0, 0.2));
            min-width: 150px;
        }

        .context-menu button,
        .condition-type-picker button {
            display: block;
            width: 100%;
            padding: 8px 12px;
            border: none;
            background: none;
            text-align: left;
            cursor: pointer;
            font-size: 13px;
            font-family: inherit;
        }

        .context-menu button:hover,
        .condition-type-picker button:hover {
            background: var(--nrwc-background-hover, #e6e6e6);
        }

        .context-menu button.danger {
            color: var(--nrwc-text-color-error, #ad1625);
        }

        .context-menu button:first-child {
            border-top-left-radius: 4px;
            border-top-right-radius: 4px;
        }

        .context-menu button:last-child {
            border-bottom-left-radius: 4px;
            border-bottom-right-radius: 4px;
        }

        .condition-type-picker {
            background: var(--nrwc-background, #fff);
            border: 1px solid var(--nrwc-border-color-strong, #bbbbbb);
            border-radius: 4px;
            box-shadow: 0 2px 8px var(--nrwc-shadow, rgba(0, 0, 0, 0.2));
            min-width: 200px;
            max-height: 300px;
            overflow-y: auto;
        }

        /* Visual drop target for groups when dragging */
        .logical-group-body.sortable-drag-over {
            outline: 2px dashed rgba(0, 0, 0, 0.08);
            background: rgba(0, 0, 0, 0.02);
        }

        /* Stronger visual cue when the group is empty */
        .logical-group-body.sortable-drag-over-empty {
            min-height: 56px; /* larger area to make it easier to drop */
            border: 2px dashed rgba(0, 0, 0, 0.08);
            background: rgba(0, 0, 0, 0.03);
            padding: 8px 12px;
        }

        /* post-drop visual placeholder to smooth layout transition */
        .logical-group-body.post-drop {
            transition:
                min-height 240ms ease,
                background-color 240ms ease,
                padding 240ms ease;
            min-height: 56px !important;
            background-color: rgba(0, 0, 0, 0.02) !important;
            padding: 8px 12px !important;
        }

        /* Enable pointer events on empty state while dragging so Sortable detects drops */
        .logical-group-body.sortable-drag-over-empty .empty-state {
            pointer-events: auto;
        }

        /* Small screens: stack condition fields vertically */
        @media (max-width: 480px) {
            .condition-content {
                flex-direction: column;
                gap: 4px;
            }

            .condition-field,
            .values-container {
                width: 100%;
                min-width: 0;
            }

            .value-row {
                flex-wrap: wrap;
            }
        }
    `;

    constructor() {
        super();
        this._internalConditions = {
            id: generateId(),
            condition: 'and',
            conditions: [],
        };
        this._handleDocumentClick = this._handleDocumentClick.bind(this);
    }

    connectedCallback() {
        super.connectedCallback();
        if (this.conditions) {
            this._internalConditions = ensureIds(
                this.conditions,
            ) as LogicalCondition;
        }
        document.addEventListener('click', this._handleDocumentClick);
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        document.removeEventListener('click', this._handleDocumentClick);
        this._sortableInstances.forEach((instance) => instance.destroy());
        this._sortableInstances.clear();
        this._closeTypedInputFloatingUI();
    }

    // ===== Helper Methods =====

    /**
     * Closes all typed-input floating UI elements in the shadow root and document
     */
    private _closeTypedInputFloatingUI(
        container?: Element | Document | ShadowRoot,
    ): void {
        try {
            const containers = container
                ? [container]
                : [this.shadowRoot, document];

            containers.forEach((root) => {
                if (!root) return;
                root.querySelectorAll('ha-ws-typed-input').forEach((el) => {
                    try {
                        const typedInput = el as { closeFloating?: () => void };
                        if (typeof typedInput.closeFloating === 'function') {
                            typedInput.closeFloating();
                        }
                    } catch (_e) {
                        // Ignore errors
                    }
                });
            });
        } catch (_e) {
            // Ignore errors
        }
    }

    /**
     * Converts a ConditionPath to string for data attributes
     */
    private _pathToString(path: ConditionPath): string {
        return path.join('-');
    }

    /**
     * Parses a path string from a data attribute back to ConditionPath
     */
    private _parsePathString(pathStr: string): ConditionPath {
        if (!pathStr) return [];
        return pathStr
            .split('-')
            .filter((s) => s.length > 0)
            .map(Number);
    }

    // ===== Lifecycle and Event Handlers =====
    /**
     * Handles clicks outside of menus to close them
     */
    private _handleDocumentClick(e: MouseEvent) {
        const path = e.composedPath();
        // Close menu when clicking outside
        if (this._openMenuPath) {
            const insideMenu = path.some(
                (el) =>
                    el instanceof HTMLElement &&
                    (el.classList.contains('context-menu') ||
                        el.classList.contains('menu-button')),
            );
            if (!insideMenu) {
                this._closeMenu();
            }
        }
        // Close condition picker when clicking outside
        if (this._addConditionPath) {
            const insidePicker = path.some(
                (el) =>
                    el instanceof HTMLElement &&
                    (el.classList.contains('condition-type-picker') ||
                        el.hasAttribute('data-picker-anchor')),
            );
            if (!insidePicker) {
                this._closeConditionPicker();
            }
        }
    }

    willUpdate(changedProperties: PropertyValues) {
        if (
            changedProperties.has('conditions') &&
            this.conditions &&
            !this._isInternalUpdate
        ) {
            this._internalConditions = ensureIds(
                this.conditions,
            ) as LogicalCondition;
        }
    }

    updated(changedProperties: PropertyValues) {
        // Reset flag after checking
        if (this._isInternalUpdate) {
            // Wait for next tick to reset, allowing the update to complete
            Promise.resolve().then(() => {
                this._isInternalUpdate = false;
            });
        }

        // Initialize Sortable for all logical groups after rendering
        if (changedProperties.has('_internalConditions')) {
            this._initializeAllSortables(this._internalConditions, []);
        }

        // Sync picker overlay with _addConditionPath state
        if (
            changedProperties.has('_addConditionPath') ||
            changedProperties.has('conditionTypes')
        ) {
            const pickerOverlay = this.shadowRoot?.querySelector<VaadinOverlay>(
                '#picker-overlay',
            ) as VaadinOverlay | null | undefined;
            if (pickerOverlay) {
                if (this._addConditionPath) {
                    const pathStr = this._addConditionPath.join('-');
                    const anchorBtn =
                        this.shadowRoot?.querySelector<HTMLElement>(
                            `[data-picker-path="${pathStr}"]`,
                        );
                    if (anchorBtn) {
                        const path = this._addConditionPath;
                        pickerOverlay.positionTarget = anchorBtn;
                        pickerOverlay.renderer = (root: HTMLElement) => {
                            litRender(this._renderPickerContent(path), root);
                        };
                        if (!pickerOverlay.opened) pickerOverlay.opened = true;
                        else pickerOverlay.requestContentUpdate();
                    }
                } else {
                    pickerOverlay.opened = false;
                }
            }
        }

        // Sync menu overlay with _openMenuPath state
        if (
            changedProperties.has('_openMenuPath') ||
            changedProperties.has('_clipboardVersion')
        ) {
            const menuOverlay = this.shadowRoot?.querySelector<VaadinOverlay>(
                '#menu-overlay',
            ) as VaadinOverlay | null | undefined;
            if (menuOverlay) {
                if (this._openMenuPath) {
                    const pathStr = this._openMenuPath.join('-');
                    const anchorBtn =
                        this.shadowRoot?.querySelector<HTMLElement>(
                            `.menu-button[data-menu-path="${pathStr}"]`,
                        );
                    if (anchorBtn) {
                        const path = this._openMenuPath;
                        menuOverlay.positionTarget = anchorBtn;
                        menuOverlay.renderer = (root: HTMLElement) => {
                            litRender(this._renderMenuContent(path), root);
                        };
                        if (!menuOverlay.opened) menuOverlay.opened = true;
                        else menuOverlay.requestContentUpdate();
                    }
                } else {
                    menuOverlay.opened = false;
                }
            }
        }
    }

    /**
     * Recursively initialize Sortable instances for all logical groups
     */
    private _initializeAllSortables(
        condition: ConditionNode,
        path: ConditionPath,
    ) {
        if (isLogicalCondition(condition)) {
            this._initSortable(path);
            condition.conditions.forEach((child, index) => {
                this._initializeAllSortables(child, [...path, index]);
            });
        }
    }

    /**
     * Emits a conditions-changed event to notify parent of updates
     */
    private _emitChange() {
        this._isInternalUpdate = true;
        const cleanConditions = this.getConditions();

        this.dispatchEvent(
            new CustomEvent('conditions-changed', {
                detail: { conditions: cleanConditions },
                bubbles: true,
                composed: true,
            }),
        );
    }

    // ===== Public API Methods =====

    /**
     * Gets the current conditions tree without internal IDs
     */
    getConditions(): ConditionNode {
        return removeIds(this._internalConditions);
    }

    /**
     * Sets the conditions tree with proper ID management
     */
    setConditions(conditions: ConditionNode): void {
        this._internalConditions = ensureIds(conditions) as LogicalCondition;
        this.requestUpdate();
    }

    /**
     * Sets the available condition types programmatically.
     * This mirrors `setConditions` and allows setting types via a function call
     * rather than passing them as a property in markup.
     */
    setConditionTypes(conditionTypes: (string | ConditionType)[]): void {
        this.conditionTypes =
            HaConditionsEditor.resolveConditionTypes(conditionTypes);
        // Request an update so any dependent UI (pickers, menu items, etc.) re-renders
        this.requestUpdate();
    }

    /**
     * Updates a condition at path with partial updates
     */
    private _updateCondition(
        path: ConditionPath,
        updates: Partial<ConditionNode>,
        skipEmit: boolean = false,
    ) {
        const updated = updateConditionAtPath(
            this._internalConditions,
            path,
            (node) => ({
                ...node,
                ...updates,
            }),
        );
        this._internalConditions = updated as LogicalCondition;
        this.requestUpdate();
        if (!skipEmit) {
            this._emitChange();
        }
    }

    // ===== Condition Picker Methods =====

    private _addCondition(path: ConditionPath, _event?: Event) {
        // Toggle: clicking the same button again should hide the picker
        if (
            this._addConditionPath &&
            this._pathsEqual(this._addConditionPath, path)
        ) {
            this._closeConditionPicker();
            return;
        }
        this._addConditionPath = path;
        this._openMenuPath = null; // Close any open context menu
        this.requestUpdate();
    }

    /**
     * Adds a new condition of the specified type
     * @param path The path where to add the condition
     * @param conditionType The type of condition to create
     */
    private _addConditionOfType(path: ConditionPath, conditionType: string) {
        const selectedType = this.conditionTypes.find(
            (t) => t.value === conditionType,
        );
        const entityField = selectedType?.fields?.find(
            (f): f is TypedInputFieldDef | ComboboxFieldDef =>
                (f.type === 'typed-input' || f.type === 'combobox') &&
                f.key === 'entity',
        );
        const propField = selectedType?.fields?.find(
            (f): f is TypedInputFieldDef =>
                f.type === 'typed-input' && f.key === 'property',
        );
        const valField = selectedType?.fields?.find(
            (f): f is TypedInputFieldDef =>
                f.type === 'typed-input' && f.key === 'value',
        );
        const logicField = selectedType?.fields?.find(
            (f): f is SelectFieldDef =>
                f.type === 'select' && f.key === 'logic',
        );

        const newCondition: BaseCondition = {
            id: generateId(),
            condition: conditionType,
            ...(entityField ? { entity: entityField.default ?? '' } : {}),
            property: '',
            ...(propField
                ? { propertyType: propField.defaultType ?? propField.types[0] }
                : {}),
            logic: logicField?.default ?? 'is',
            values: [{ value: '', valueType: valField?.defaultType ?? 'str' }],
        };

        // Add condition to the selected group if the target is a logical group
        const targetGroup = getLogicalGroupAtPath(
            this._internalConditions,
            path,
        );
        if (targetGroup) {
            this._addConditionAtPath(path, newCondition);
        }
        // Close the picker and cleanup any portal or auto-update
        this._closeConditionPicker();
    }

    /**
     * Closes the condition type picker
     */
    private _closeConditionPicker() {
        this._addConditionPath = null;
        this.requestUpdate();
    }

    private _scrollToConditionById(id: string | null) {
        if (!id) return;
        const target =
            (this.shadowRoot?.querySelector(
                `[data-condition-id="${id}"]`,
            ) as HTMLElement | null) || null;
        if (!target) return;
        // Ensure we perform a smooth scroll only if off-screen
        const rect = target.getBoundingClientRect();
        const margin = 8;
        if (rect.top < margin || rect.bottom > window.innerHeight - margin) {
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        // Also focus the element for clarity (accessibility)
        try {
            (target as HTMLElement).focus({ preventScroll: true });
        } catch (_e) {
            // Prevent focus-related errors in testing environments
        }
    }

    // ===== Condition Tree Manipulation =====

    /**
     * Adds a new logical group (AND/OR/NOT) at the specified path
     * @param path Where to add the logical group
     * @param operator The logical operator for the group
     */
    private _addLogicalGroup(
        path: ConditionPath,
        operator: 'and' | 'or' | 'not' = 'and',
    ) {
        const newGroup: LogicalCondition = {
            id: generateId(),
            condition: operator,
            conditions: [],
        };

        const parentGroup = getLogicalGroupAtPath(
            this._internalConditions,
            path,
        );
        if (parentGroup) {
            this._addConditionAtPath(path, newGroup);
        }
    }

    /**
     * Adds a condition to the tree at the specified path
     */
    private _addConditionAtPath(
        path: ConditionPath,
        newCondition: ConditionNode,
    ) {
        const targetGroup = getLogicalGroupAtPath(
            this._internalConditions,
            path,
        );
        let updated: ConditionNode;
        if (targetGroup && targetGroup.conditions.length > 0) {
            const lastIndex = targetGroup.conditions.length - 1;
            const insertAfterPath = [...path, lastIndex];
            updated = insertConditionAfterPath(
                this._internalConditions,
                insertAfterPath,
                newCondition,
            );
        } else {
            updated = insertConditionAtPath(
                this._internalConditions,
                path,
                newCondition,
            );
        }

        this._internalConditions = updated as LogicalCondition;
        this.requestUpdate();
        this._emitChange();
    }

    private _insertConditionAtIndex(
        root: LogicalCondition,
        parentPath: ConditionPath,
        index: number,
        condition: ConditionNode,
    ): LogicalCondition {
        // Use the condition as-is if it already has an ID (e.g., from drag-drop)
        // Only call ensureIds for NEW conditions that don't have IDs
        const conditionWithId = condition.id ? condition : ensureIds(condition);

        const insertIntoGroup = (
            group: LogicalCondition,
            insertIndex: number,
        ): LogicalCondition => {
            const clampedIndex = Math.max(
                0,
                Math.min(insertIndex, group.conditions.length),
            );
            return {
                ...group,
                conditions: [
                    ...group.conditions.slice(0, clampedIndex),
                    conditionWithId,
                    ...group.conditions.slice(clampedIndex),
                ],
            };
        };

        if (parentPath.length === 0) {
            return insertIntoGroup(root, index);
        }

        const parentNode = getConditionAtPath(root, parentPath);
        if (!parentNode || !isLogicalCondition(parentNode)) {
            console.warn(
                '_insertConditionAtIndex: Parent not found, falling back to root',
            );
            return insertIntoGroup(root, index);
        }

        return updateConditionAtPath(root, parentPath, () =>
            insertIntoGroup(parentNode, index),
        ) as LogicalCondition;
    }

    private _adjustPathAfterRemoval(
        targetPath: ConditionPath,
        removedPath: ConditionPath,
    ): ConditionPath {
        if (removedPath.length === 0 || targetPath.length === 0) {
            return targetPath;
        }

        const parentLength = removedPath.length - 1;
        if (parentLength < 0 || targetPath.length <= parentLength) {
            return targetPath;
        }

        for (let i = 0; i < parentLength; i++) {
            if (targetPath[i] !== removedPath[i]) {
                return targetPath;
            }
        }

        const compareIndex = parentLength;
        if (targetPath[compareIndex] > removedPath[compareIndex]) {
            const adjusted = [...targetPath];
            adjusted[compareIndex] = adjusted[compareIndex] - 1;
            return adjusted;
        }

        return targetPath;
    }

    /**
     * Deletes a condition at the specified path
     */
    private _deleteCondition(path: ConditionPath) {
        const updated = deleteConditionAtPath(this._internalConditions, path);
        this._internalConditions = updated as LogicalCondition;
        this.requestUpdate();
        this._emitChange();
    }

    // ===== Value Management =====

    /**
     * Adds an empty value to a condition's values array
     */
    private _addValue(path: ConditionPath) {
        const condition = getConditionAtPath(
            this._internalConditions,
            path,
        ) as BaseCondition;
        if (condition && !isLogicalCondition(condition)) {
            const values = condition.values || [];
            this._updateCondition(path, {
                values: [...values, { value: '', valueType: 'str' }],
            });
        }
    }

    /**
     * Removes a value at the specified index from a condition
     */
    private _removeValue(path: ConditionPath, valueIndex: number) {
        const condition = getConditionAtPath(
            this._internalConditions,
            path,
        ) as BaseCondition;
        if (condition && !isLogicalCondition(condition) && condition.values) {
            this._updateCondition(path, {
                values: condition.values.filter(
                    (_: ConditionValue, i: number) => i !== valueIndex,
                ),
            });
        }
    }

    /**
     * Updates a specific value field with debouncing
     */
    private _updateValue(
        path: ConditionPath,
        valueIndex: number,
        field: 'value' | 'valueType',
        newValue: string,
    ) {
        // Get fresh condition from current state
        const freshCondition = getConditionAtPath(
            this._internalConditions,
            path,
        ) as BaseCondition;

        if (
            freshCondition &&
            !isLogicalCondition(freshCondition) &&
            freshCondition.values
        ) {
            const newValues = freshCondition.values.map(
                (v: ConditionValue, i: number) =>
                    i === valueIndex ? { ...v, [field]: newValue } : v,
            );
            // Update without emitting change
            this._updateCondition(
                path,
                {
                    values: newValues,
                },
                true,
            );

            // Debounce the emit change
            if (this._emitChangeTimeout) {
                clearTimeout(this._emitChangeTimeout);
            }
            this._emitChangeTimeout = window.setTimeout(() => {
                this._emitChange();
                this._emitChangeTimeout = null;
            }, DEBOUNCE_DELAY);
        }
    }

    /**
     * Updates a condition's property with debouncing
     */
    private _updateProperty(path: ConditionPath, newValue: string) {
        // Update without emitting change
        this._updateCondition(path, { property: newValue }, true);

        // Debounce the emit change
        if (this._emitChangeTimeout) {
            clearTimeout(this._emitChangeTimeout);
        }
        this._emitChangeTimeout = window.setTimeout(() => {
            this._emitChange();
            this._emitChangeTimeout = null;
        }, DEBOUNCE_DELAY);
    }

    /**
     * Gets the required number of values for a logic operator
     */
    private _getRequiredValueCount(logic: string): number {
        if (logic === 'between') return 2;
        if (logic === 'in' || logic === 'not_in') return -1; // Variable
        return 1;
    }

    private _adjustValuesForLogic(
        condition: BaseCondition,
        newLogic: string,
    ): ConditionValue[] {
        const currentValues = condition.values || [
            { value: '', valueType: 'str' },
        ];
        const requiredCount = this._getRequiredValueCount(newLogic);

        if (requiredCount === -1) {
            // Variable count - ensure at least 1
            return currentValues.length > 0
                ? currentValues
                : [{ value: '', valueType: 'str' }];
        }

        if (currentValues.length < requiredCount) {
            // Add missing values
            const toAdd = requiredCount - currentValues.length;
            return [
                ...currentValues,
                ...Array(toAdd).fill({ value: '', valueType: 'str' }),
            ];
        }

        if (currentValues.length > requiredCount) {
            // Trim excess values
            return currentValues.slice(0, requiredCount);
        }

        return currentValues;
    }

    // ===== Sortable.js Integration =====

    /**
     * Initialize Sortable.js for a logical group's condition list
     * @param path Path to the logical group
     */
    private _initSortable(path: ConditionPath) {
        // Wait for next frame to ensure DOM is ready
        requestAnimationFrame(() => {
            const pathKey = this._pathToString(path);
            const selector = `[data-sortable-path="${pathKey}"]`;
            const container = this.shadowRoot?.querySelector(selector);

            if (!container) return;

            // Destroy existing instance if it exists
            const existingInstance = this._sortableInstances.get(pathKey);
            if (existingInstance) {
                // If a drag is currently in progress (Sortable inserts a ghost), do not destroy
                // the instance immediately as this can leave internal mappings null while
                // Sortable is processing events. Postpone destroy until the ghost is removed.
                const ghostCheck = () =>
                    !!document.querySelector('.sortable-ghost');
                if (ghostCheck()) {
                    const intervalId = window.setInterval(() => {
                        if (!ghostCheck()) {
                            try {
                                existingInstance.destroy();
                            } catch (_e) {
                                // ignore
                            }
                            clearInterval(intervalId);
                        }
                    }, 50);
                } else {
                    try {
                        existingInstance.destroy();
                    } catch (_e) {
                        // ignore
                    }
                }
            }

            let sortable: Sortable | null = null;
            try {
                sortable = new Sortable(container as HTMLElement, {
                    group: 'nested-conditions',
                    animation: 150,
                    fallbackOnBody: true,
                    swapThreshold: 0.65,
                    handle: '.drag-handle',
                    ghostClass: 'sortable-ghost',
                    chosenClass: 'sortable-chosen',
                    dragClass: 'sortable-drag',
                    emptyInsertThreshold: 40,

                    onMove: (evt) => {
                        // Add class to container when dragging over it
                        const toContainer = evt.to;
                        if (toContainer) {
                            toContainer.classList.add('sortable-drag-over');
                            // Add an explicit class when container is empty so UI can show clear drop area
                            if (toContainer.querySelector('.empty-state')) {
                                toContainer.classList.add(
                                    'sortable-drag-over-empty',
                                );
                            } else {
                                toContainer.classList.remove(
                                    'sortable-drag-over-empty',
                                );
                            }
                        }
                        // Remove class from previous container when leaving
                        const fromContainer = evt.from;
                        if (fromContainer && fromContainer !== toContainer) {
                            fromContainer.classList.remove(
                                'sortable-drag-over',
                            );
                            fromContainer.classList.remove(
                                'sortable-drag-over-empty',
                            );
                        }
                        return true;
                    },
                    onStart: (_evt) => {
                        // Close editor-level floating menus when a drag starts to prevent errors
                        this._closeMenu();
                        this._closeConditionPicker();

                        // Close all typed input floating UIs
                        this._closeTypedInputFloatingUI();

                        // Emit document event for nested components
                        try {
                            document.dispatchEvent(
                                new CustomEvent('nr-conditions-dragstart', {
                                    bubbles: true,
                                    composed: true,
                                }),
                            );
                        } catch (_e) {
                            // ignore
                        }
                    },

                    onAdd: (evt) => {
                        // Handle cross-list add events (drop into a different group)
                        const { oldIndex, newIndex, from, to } = evt;
                        if (oldIndex === undefined || newIndex === undefined)
                            return;

                        const fromPath = this._parsePathString(
                            from?.getAttribute('data-sortable-path') || '',
                        ) as ConditionPath;
                        const toPath = this._parsePathString(
                            to?.getAttribute('data-sortable-path') || '',
                        ) as ConditionPath;
                        const sourcePath = [...fromPath, oldIndex as number];
                        const destinationPath = this._adjustPathAfterRemoval(
                            toPath,
                            sourcePath as ConditionPath,
                        );

                        // If the destination is inside the node being moved (i.e., a parent is being
                        // dragged into one of its descendants), ignore the drop and revert. Sortable
                        // may expose containers or indices that are descendants of the dragged node
                        // — this case would lead to inconsistent state where the node is removed but
                        // never inserted, making the node appear to 'disappear'. Silently abort.
                        const destFullPath = [...toPath, newIndex as number];
                        if (
                            this._isDescendant(
                                destFullPath as number[],
                                sourcePath as ConditionPath,
                            ) ||
                            this._isDescendant(
                                toPath as number[],
                                sourcePath as ConditionPath,
                            )
                        ) {
                            // Remove the DOM node Sortable inserted and do not mutate the state
                            evt.item?.remove();
                            return;
                        }
                        const draggedCondition = getConditionAtPath(
                            this._internalConditions,
                            sourcePath as ConditionPath,
                        );

                        if (!draggedCondition) {
                            console.error(
                                'onAdd: draggedCondition not found at path',
                                sourcePath,
                            );
                            return;
                        }

                        const draggedId = draggedCondition.id;

                        // Remove the DOM node Sortable inserted so Lit re-renders it
                        // Close any nested floating UI before removing
                        this._closeTypedInputFloatingUI(
                            evt.item as HTMLElement,
                        );

                        // Defer removal until after Lit re-renders
                        this.updateComplete
                            .then(() => {
                                try {
                                    if (this.isConnected) evt.item?.remove();
                                } catch (_err) {
                                    // ignore
                                }
                            })
                            .catch(() => {
                                // ignore
                            });

                        let updated = deleteConditionAtPath(
                            this._internalConditions,
                            sourcePath as ConditionPath,
                        ) as LogicalCondition;
                        // If the destination cannot accept additional children (e.g. a filled 'not' group),
                        // fall back to inserting after that group in its parent.
                        const destParentNode = getLogicalGroupAtPath(
                            updated,
                            destinationPath as ConditionPath,
                        );
                        if (!destParentNode) {
                            const parentOfDest = (
                                destinationPath as ConditionPath
                            ).slice(0, -1);
                            const indexOfDest = (
                                destinationPath as ConditionPath
                            )[(destinationPath as ConditionPath).length - 1];
                            const insertAfterPath = [
                                ...parentOfDest,
                                indexOfDest,
                            ];
                            updated = insertConditionAfterPath(
                                updated,
                                insertAfterPath,
                                draggedCondition,
                            ) as LogicalCondition;
                        } else {
                            updated = this._insertConditionAtIndex(
                                updated,
                                destinationPath as ConditionPath,
                                newIndex as number,
                                draggedCondition,
                            );
                        }

                        // Force Lit to re-render by stripping and regenerating all IDs
                        const withoutIds = removeIds(updated);
                        this._internalConditions = ensureIds(
                            withoutIds,
                        ) as LogicalCondition;
                        this.requestUpdate('_internalConditions');

                        // Verify the condition was actually inserted
                        const verifyPath = [...destinationPath, newIndex];
                        const verifyCondition = getConditionAtPath(
                            updated,
                            verifyPath,
                        );
                        if (!verifyCondition) {
                            console.error(
                                'onAdd: Condition not found after insert!',
                                {
                                    draggedId,
                                    expectedPath: verifyPath,
                                    destinationPath,
                                    newIndex,
                                },
                            );
                        } else if (verifyCondition.id !== draggedId) {
                            console.error('onAdd: Wrong condition at path!', {
                                expected: draggedId,
                                found: verifyCondition.id,
                                path: verifyPath,
                            });
                        }

                        this.requestUpdate();
                        this._emitChange();
                        // Mark newly inserted for visual animation
                        const insertedId = draggedCondition.id;
                        if (insertedId) {
                            this._justInsertedId = insertedId;
                            if (this._justInsertedClearTimeout) {
                                clearTimeout(this._justInsertedClearTimeout);
                            }
                            this._justInsertedClearTimeout = window.setTimeout(
                                () => {
                                    this._justInsertedId = null;
                                    this.requestUpdate();
                                    this._justInsertedClearTimeout = null;
                                },
                                420,
                            );
                        }

                        // Add a short-lived visual placeholder in the destination container
                        try {
                            const destContainer = evt.to as HTMLElement | null;
                            if (destContainer) {
                                destContainer.classList.add('post-drop');
                                window.setTimeout(() => {
                                    destContainer.classList.remove('post-drop');
                                }, 300);
                            }
                        } catch (_e) {
                            // ignore if not in DOM
                        }
                    },

                    onEnd: (evt) => {
                        // Remove drag-over class from all containers
                        this.shadowRoot
                            ?.querySelectorAll(
                                '.sortable-drag-over, .sortable-drag-over-empty',
                            )
                            .forEach((el) => {
                                el.classList.remove('sortable-drag-over');
                                el.classList.remove('sortable-drag-over-empty');
                            });

                        const { oldIndex, newIndex, from, to } = evt;

                        if (oldIndex === undefined || newIndex === undefined)
                            return;
                        // If the item was moved to a different container, it is handled by onAdd; skip here
                        if (from !== to) return;
                        if (oldIndex === newIndex && from === to) return;

                        const fromPath = this._parsePathString(
                            from?.getAttribute('data-sortable-path') || '',
                        );
                        const toPath = this._parsePathString(
                            to?.getAttribute('data-sortable-path') || '',
                        );

                        // Get the condition being moved (same-container reorder)
                        const sourcePath = [...fromPath, oldIndex];
                        const destinationPath = this._adjustPathAfterRemoval(
                            toPath,
                            sourcePath,
                        );
                        const draggedCondition = getConditionAtPath(
                            this._internalConditions,
                            sourcePath,
                        );

                        if (!draggedCondition) {
                            console.error(
                                'onEnd: draggedCondition not found at path',
                                sourcePath,
                            );
                            return;
                        }

                        const draggedId = draggedCondition.id;

                        // Close nested floating UI before removing DOM node
                        this._closeTypedInputFloatingUI(
                            evt.item as HTMLElement,
                        );
                        if (from)
                            this._closeTypedInputFloatingUI(
                                from as HTMLElement,
                            );
                        if (to)
                            this._closeTypedInputFloatingUI(to as HTMLElement);

                        // Defer removal until Lit re-renders
                        this.updateComplete
                            .then(() => {
                                try {
                                    if (this.isConnected) evt.item?.remove();
                                } catch (_err) {
                                    // ignore
                                }
                            })
                            .catch(() => {
                                // ignore
                            });

                        // Remove from source
                        let updated = deleteConditionAtPath(
                            this._internalConditions,
                            sourcePath,
                        ) as LogicalCondition;

                        updated = this._insertConditionAtIndex(
                            updated,
                            destinationPath,
                            newIndex,
                            draggedCondition,
                        );

                        // Force Lit to re-render by stripping and regenerating all IDs
                        const withoutIds = removeIds(updated);
                        this._internalConditions = ensureIds(
                            withoutIds,
                        ) as LogicalCondition;
                        this.requestUpdate('_internalConditions');

                        // Verify the condition was actually inserted
                        const verifyPath = [...destinationPath, newIndex];
                        const verifyCondition = getConditionAtPath(
                            updated,
                            verifyPath,
                        );
                        if (!verifyCondition) {
                            console.error(
                                'onEnd: Condition not found after insert!',
                                {
                                    draggedId,
                                    expectedPath: verifyPath,
                                    destinationPath,
                                    newIndex,
                                },
                            );
                        } else if (verifyCondition.id !== draggedId) {
                            console.error('onEnd: Wrong condition at path!', {
                                expected: draggedId,
                                found: verifyCondition.id,
                                path: verifyPath,
                            });
                        }

                        this.requestUpdate();
                        this._emitChange();
                        try {
                            document.dispatchEvent(
                                new CustomEvent('nr-conditions-dragend', {
                                    bubbles: true,
                                    composed: true,
                                }),
                            );
                        } catch (_e) {
                            // ignore
                        }
                        // Mark newly inserted for visual animation
                        const insertedId = draggedCondition.id;
                        if (insertedId) {
                            this._justInsertedId = insertedId;
                            if (this._justInsertedClearTimeout) {
                                clearTimeout(this._justInsertedClearTimeout);
                            }
                            this._justInsertedClearTimeout = window.setTimeout(
                                () => {
                                    this._justInsertedId = null;
                                    this.requestUpdate();
                                    this._justInsertedClearTimeout = null;
                                },
                                420,
                            );
                        }
                    },
                });
            } catch (_e) {
                // In case Sortable initialization throws, log and continue without crashing the app.
                // This can occur if DOM nodes are in an unexpected state during render; we
                // prefer to avoid a hard crash and allow the editor to remain functional.

                console.warn('Sortable init failed for path', pathKey, _e);
            }

            if (sortable) {
                this._sortableInstances.set(pathKey, sortable);
            }
        });
    }

    private _insertConditionBeforePath(
        condition: ConditionNode,
        path: number[],
        newCondition: ConditionNode,
    ): ConditionNode {
        if (isLogicalCondition(condition)) {
            if (path.length === 1) {
                const index = path[0];
                return {
                    ...condition,
                    conditions: [
                        ...condition.conditions.slice(0, index),
                        newCondition,
                        ...condition.conditions.slice(index),
                    ],
                };
            }

            const [index, ...rest] = path;
            return {
                ...condition,
                conditions: condition.conditions.map((c, i) =>
                    i === index
                        ? this._insertConditionBeforePath(c, rest, newCondition)
                        : c,
                ),
            };
        }
        return condition;
    }

    private _insertConditionAfterPath(
        path: number[],
        newCondition: ConditionNode,
    ) {
        const updated = this._insertConditionAfterPathHelper(
            this._internalConditions,
            path,
            newCondition,
        );
        this._internalConditions = updated as LogicalCondition;
        this.requestUpdate();
        this._emitChange();
    }

    private _insertConditionAfterPathHelper(
        condition: ConditionNode,
        path: number[],
        newCondition: ConditionNode,
    ): ConditionNode {
        if (isLogicalCondition(condition)) {
            if (path.length === 1) {
                const index = path[0];
                return {
                    ...condition,
                    conditions: [
                        ...condition.conditions.slice(0, index + 1),
                        newCondition,
                        ...condition.conditions.slice(index + 1),
                    ],
                };
            }

            const [index, ...rest] = path;
            return {
                ...condition,
                conditions: condition.conditions.map((c, i) =>
                    i === index
                        ? this._insertConditionAfterPathHelper(
                              c,
                              rest,
                              newCondition,
                          )
                        : c,
                ),
            };
        }
        return condition;
    }

    // ===== Context Menu Methods =====

    private _toggleMenu(path: number[], _event?: Event) {
        if (this._openMenuPath && this._pathsEqual(this._openMenuPath, path)) {
            this._openMenuPath = null;
        } else {
            this._openMenuPath = path;
            // Close any open add condition picker
            this._closeConditionPicker();
        }
        this.requestUpdate();
    }

    private _closeMenu() {
        this._openMenuPath = null;
        this.requestUpdate();
    }

    // ===== Condition ID to Path Mapping =====

    private _getPathForConditionId(conditionId: string): ConditionPath | null {
        if (!conditionId) {
            return null;
        }
        return this._findPathById(this._internalConditions, conditionId, []);
    }

    private _findPathById(
        node: ConditionNode,
        conditionId: string,
        currentPath: ConditionPath,
    ): ConditionPath | null {
        if ((node as ConditionNode).id === conditionId) {
            return currentPath;
        }
        if (isLogicalCondition(node)) {
            for (let i = 0; i < node.conditions.length; i++) {
                const result = this._findPathById(
                    node.conditions[i],
                    conditionId,
                    [...currentPath, i],
                );
                if (result) {
                    return result;
                }
            }
        }
        return null;
    }

    private _withPathForConditionId(
        conditionId: string,
        callback: (path: ConditionPath) => void,
    ) {
        const path = this._getPathForConditionId(conditionId);
        if (path) {
            callback(path);
        }
    }

    // ===== Clipboard Operations (Copy/Cut/Paste/Duplicate) =====

    /**
     * Duplicates a condition and inserts it after the original
     */
    private _duplicateCondition(path: ConditionPath) {
        const condition = getConditionAtPath(this._internalConditions, path);
        if (!condition) return;

        const duplicated = cloneCondition(condition);

        // Insert after the current condition
        this._insertConditionAfterPath(path, duplicated);
        this._closeMenu();
    }

    /**
     * Cuts a condition to clipboard
     */
    private _cutCondition(path: ConditionPath) {
        const condition = getConditionAtPath(this._internalConditions, path);
        if (!condition) return;

        HaConditionsEditor._sharedClipboard = {
            condition: JSON.parse(JSON.stringify(condition)),
            action: 'cut',
        };
        this._clipboardVersion++;
        this._deleteCondition(path);
        this._closeMenu();
    }

    /**
     * Copies a condition to clipboard
     */
    private _copyCondition(path: ConditionPath) {
        const condition = getConditionAtPath(this._internalConditions, path);
        if (!condition) return;

        // If copying root (path.length === 0), copy with the same wrapper as the root level
        let conditionToCopy = condition;
        if (path.length === 0 && isLogicalCondition(condition)) {
            conditionToCopy = {
                condition: condition.condition,
                conditions: condition.conditions.map((c) =>
                    JSON.parse(JSON.stringify(c)),
                ),
            };
        }

        HaConditionsEditor._sharedClipboard = {
            condition: JSON.parse(JSON.stringify(conditionToCopy)),
            action: 'copy',
        };
        this._clipboardVersion++;
        this._closeMenu();
    }

    private _duplicateConditionById(conditionId: string) {
        this._withPathForConditionId(conditionId, (path) =>
            this._duplicateCondition(path),
        );
    }

    private _cutConditionById(conditionId: string) {
        this._withPathForConditionId(conditionId, (path) =>
            this._cutCondition(path),
        );
    }

    private _copyConditionById(conditionId: string) {
        this._withPathForConditionId(conditionId, (path) =>
            this._copyCondition(path),
        );
    }

    private _deleteConditionById(conditionId: string) {
        this._withPathForConditionId(conditionId, (path) =>
            this._deleteCondition(path),
        );
    }

    private _pasteCondition(path: number[]) {
        if (!HaConditionsEditor._sharedClipboard) return;

        const pastedCondition = JSON.parse(
            JSON.stringify(HaConditionsEditor._sharedClipboard.condition),
        );

        // Generate new IDs for pasted condition and all children
        const assignNewIds = (node: ConditionNode): ConditionNode => {
            const newNode = { ...node, id: generateId() };
            if (isLogicalCondition(newNode)) {
                newNode.conditions = newNode.conditions.map(assignNewIds);
            }
            return newNode;
        };

        const newCondition = assignNewIds(pastedCondition);

        // If the target path is a logical group, add into it; otherwise, paste after the target condition
        const target = getConditionAtPath(this._internalConditions, path);
        if (target && isLogicalCondition(target)) {
            this._addConditionAtPath(path, newCondition);
        } else {
            // Paste after condition
            this._insertConditionAfterPath(path, newCondition);
        }
        this._closeMenu();
        // After paste, scroll to the new pasted condition if possible
        const newId = newCondition.id;
        if (newId) {
            // Wait for the component to finish rendering then scroll
            this.updateComplete.then(() => this._scrollToConditionById(newId));
        }
    }

    // ===== Path Utility Methods =====

    /**
     * Checks if two paths are equal
     */
    private _pathsEqual(path1: ConditionPath, path2: ConditionPath): boolean {
        if (path1.length !== path2.length) return false;
        return path1.every((val, idx) => val === path2[idx]);
    }

    private _isDescendant(
        potentialDescendant: number[],
        ancestor: number[],
    ): boolean {
        if (potentialDescendant.length <= ancestor.length) return false;
        return ancestor.every((val, idx) => val === potentialDescendant[idx]);
    }

    /**
     * Checks if two paths have the same parent
     */
    private _isSameParent(path1: ConditionPath, path2: ConditionPath): boolean {
        if (path1.length !== path2.length) return false;
        if (path1.length === 0) return false;
        const parent1 = path1.slice(0, -1);
        const parent2 = path2.slice(0, -1);
        return this._pathsEqual(parent1, parent2);
    }

    private _justInsertedId: string | null = null;
    private _justInsertedClearTimeout?: number | null = null;

    // ===== Render Methods =====

    render() {
        return html`
            <div class="conditions-editor">
                ${this._renderCondition(this._internalConditions, [], true)}
            </div>
            <ha-ws-positioned-overlay
                id="picker-overlay"
                no-vertical-overlap
                .modeless=${true}
                @opened-changed=${this._onPickerOpenedChanged}
            ></ha-ws-positioned-overlay>
            <ha-ws-positioned-overlay
                id="menu-overlay"
                no-vertical-overlap
                horizontal-align="end"
                .modeless=${true}
                @opened-changed=${this._onMenuOpenedChanged}
            ></ha-ws-positioned-overlay>
        `;
    }

    private _onPickerOpenedChanged(e: CustomEvent) {
        if (!e.detail.value && this._addConditionPath) {
            this._addConditionPath = null;
        }
    }

    private _onMenuOpenedChanged(e: CustomEvent) {
        if (!e.detail.value && this._openMenuPath) {
            this._openMenuPath = null;
        }
    }

    private _renderPickerContent(path: ConditionPath): TemplateResult {
        return html`
            <style>
                .condition-type-picker {
                    background: var(--nrwc-background, #fff);
                    border: 1px solid var(--nrwc-border-color-strong, #bbbbbb);
                    border-radius: 4px;
                    box-shadow: 0 2px 8px var(--nrwc-shadow, rgba(0, 0, 0, 0.2));
                    min-width: 200px;
                    max-height: 300px;
                    overflow-y: auto;
                    font-family: var(
                        --nrwc-font-family,
                        'Helvetica Neue',
                        Arial,
                        Helvetica,
                        sans-serif
                    );
                    font-size: var(--nrwc-font-size, 14px);
                }
                .condition-type-picker button {
                    display: block;
                    width: 100%;
                    padding: 8px 12px;
                    border: none;
                    background: none;
                    text-align: left;
                    cursor: pointer;
                    font-size: 13px;
                    font-family: inherit;
                    box-sizing: border-box;
                }
                .condition-type-picker button:hover {
                    background: var(--nrwc-background-hover, #e6e6e6);
                }
                .condition-type-picker button:first-child {
                    border-top-left-radius: 4px;
                    border-top-right-radius: 4px;
                }
                .condition-type-picker button:last-child {
                    border-bottom-left-radius: 4px;
                    border-bottom-right-radius: 4px;
                }
            </style>
            <div class="condition-type-picker">
                ${this.conditionTypes.map(
                    (type) => html`
                        <button
                            @click=${() => this._addConditionOfType(path, type.value)}
                        >
                            ${type.label}
                        </button>
                    `,
                )}
            </div>
        `;
    }

    private _renderMenuContent(path: ConditionPath): TemplateResult {
        const isRoot = path.length === 0;
        const condition = getConditionAtPath(this._internalConditions, path);
        const conditionId = condition?.id ?? '';
        return html`
            <style>
                .context-menu {
                    background: var(--nrwc-background, #fff);
                    border: 1px solid var(--nrwc-border-color-strong, #bbbbbb);
                    border-radius: 4px;
                    box-shadow: 0 2px 8px var(--nrwc-shadow, rgba(0, 0, 0, 0.2));
                    min-width: 150px;
                    font-family: var(
                        --nrwc-font-family,
                        'Helvetica Neue',
                        Arial,
                        Helvetica,
                        sans-serif
                    );
                    font-size: var(--nrwc-font-size, 14px);
                    overflow: hidden;
                }
                .context-menu button {
                    display: block;
                    width: 100%;
                    padding: 8px 12px;
                    border: none;
                    background: none;
                    text-align: left;
                    cursor: pointer;
                    font-size: 13px;
                    font-family: inherit;
                    box-sizing: border-box;
                }
                .context-menu button:hover {
                    background: var(--nrwc-background-hover, #e6e6e6);
                }
                .context-menu button.danger {
                    color: var(--nrwc-text-color-error, #ad1625);
                }
                .context-menu button:first-child {
                    border-top-left-radius: 4px;
                    border-top-right-radius: 4px;
                }
                .context-menu button:last-child {
                    border-bottom-left-radius: 4px;
                    border-bottom-right-radius: 4px;
                }
            </style>
            <div class="context-menu">
                ${
                    !isRoot
                        ? html`
                              <button
                                  type="button"
                                  @click=${() => {
                                      this._duplicateCondition(path);
                                      this._closeMenu();
                                  }}
                              >
                                  Duplicate
                              </button>
                          `
                        : ''
                }
                <button
                    type="button"
                    @click=${() => {
                        this._copyCondition(path);
                        this._closeMenu();
                    }}
                >
                    Copy
                </button>
                ${
                    !isRoot
                        ? html`
                              <button
                                  type="button"
                                  @click=${() => {
                                      this._cutCondition(path);
                                      this._closeMenu();
                                  }}
                              >
                                  Cut
                              </button>
                          `
                        : ''
                }
                ${
                    HaConditionsEditor._sharedClipboard &&
                    this._clipboardVersion >= 0
                        ? html`
                              <button
                                  type="button"
                                  @click=${() => {
                                      this._pasteCondition(path);
                                      this._closeMenu();
                                  }}
                              >
                                  Paste
                              </button>
                          `
                        : ''
                }
                ${
                    !isRoot
                        ? html`
                              <button
                                  class="danger"
                                  @click=${() => {
                                      this._deleteConditionById(conditionId);
                                      this._closeMenu();
                                  }}
                              >
                                  Delete
                              </button>
                          `
                        : ''
                }
            </div>
        `;
    }

    private _renderCondition(
        condition: ConditionNode,
        path: number[],
        isRoot: boolean = false,
    ): TemplateResult {
        if (isLogicalCondition(condition)) {
            return this._renderLogicalGroup(condition, path, isRoot);
        }
        return this._renderBaseCondition(condition, path);
    }

    private _renderLogicalGroup(
        group: LogicalCondition,
        path: number[],
        isRoot: boolean,
    ): TemplateResult {
        // Always get the fresh group from _internalConditions to ensure reactivity
        const freshGroup = (
            path.length === 0
                ? this._internalConditions
                : getConditionAtPath(this._internalConditions, path)
        ) as LogicalCondition;

        if (!freshGroup || !isLogicalCondition(freshGroup)) {
            console.warn('_renderLogicalGroup: Invalid group at path', path);
            return html``;
        }

        const classes = {
            'logical-group': true,
            [freshGroup.condition]: true,
            'recently-inserted': freshGroup.id === this._justInsertedId,
        };

        const headerClasses = {
            'logical-group-header': true,
        };

        const bodyClasses = {
            'logical-group-body': true,
        };

        return html`
      <div class=${classMap(classes)} data-condition-id="${freshGroup.id}">
        <div class=${classMap(headerClasses)}>
                    <select
            @change=${(e: Event) => {
                const target = e.target as HTMLSelectElement;
                this._updateCondition(path, {
                    condition: target.value as 'and' | 'or' | 'not',
                });
            }}
          >
            <option value="and" ?selected=${freshGroup.condition === 'and'}>
              AND
            </option>
            <option value="or" ?selected=${freshGroup.condition === 'or'}>
              OR
            </option>
            <option value="not" ?selected=${freshGroup.condition === 'not'}>
              NOT
            </option>
          </select>
          <span class="spacer"></span>
          ${html`
              <div style="display:flex; align-items:center; gap:8px;">
                  ${!isRoot ? html` <span class="drag-handle" title="Drag to move"> ⋮⋮ </span> ` : ''}
                  <div style="position: relative;">
                      <button
                          class="menu-button"
                          data-menu-anchor
                          data-menu-path="${path.join('-')}"
                          type="button"
                          aria-expanded="${
                              this._openMenuPath &&
                              this._pathsEqual(this._openMenuPath, path)
                                  ? 'true'
                                  : 'false'
                          }"
                          aria-controls="menu-${path.join('-')}"
                          @click=${(e: Event) => {
                              e.stopPropagation();
                              this._toggleMenu(path, e);
                          }}
                          title="More options"
                      >
                          ⋮
                      </button>
                  </div>
              </div>
          `}
          
        </div>
        <div
          class=${classMap(bodyClasses)}
          data-sortable-path="${path.join('-')}"
        >
          ${
              freshGroup.conditions.length === 0
                  ? html`<div class="empty-state">
                        No conditions. Add a condition or group below.
                    </div>`
                  : repeat(
                        freshGroup.conditions,
                        (c) => c.id || `fallback-${Math.random()}`,
                        (c, index) => {
                            const itemPath = [...path, index];
                            return this._renderCondition(c, itemPath);
                        },
                    )
          }
        </div>
        <div class="actions">
          ${html`
              <div style="position: relative; display: inline-block;">
                  <button
                      class="btn btn-small"
                      data-picker-anchor
                      data-picker-path="${path.join('-')}"
                      @click=${(e: Event) => {
                          e.stopPropagation();
                          this._addCondition(path, e);
                      }}
                  >
                      + Add Condition
                  </button>
              </div>
              <button
                  class="btn btn-small"
                  @click=${() => this._addLogicalGroup(path)}
              >
                  + Add Group
              </button>
          `}
          </div>
        </div>
      </div>
    `;
    }

    /**
     * Renders a single schema-driven field from a ConditionType.fields definition.
     */
    private _renderField(
        field: ConditionFieldDef,
        path: ConditionPath,
        freshCondition: BaseCondition,
    ): TemplateResult {
        if (field.type === 'select') {
            const currentValue =
                field.key === 'logic'
                    ? freshCondition.logic ||
                      field.default ||
                      field.options[0]?.value ||
                      ''
                    : freshCondition.property ||
                      field.default ||
                      field.options[0]?.value ||
                      '';

            return html`
                <div class="condition-field">
                    <label>${field.label}</label>
                    <select
                        @change=${(e: Event) => {
                            const target = e.target as HTMLSelectElement;
                            if (field.key === 'logic') {
                                const adjustedValues =
                                    this._adjustValuesForLogic(
                                        freshCondition,
                                        target.value,
                                    );
                                this._updateCondition(path, {
                                    logic: target.value,
                                    values: adjustedValues,
                                });
                            } else {
                                this._updateCondition(path, {
                                    property: target.value,
                                });
                            }
                        }}
                    >
                        ${field.options.map(
                            (op) =>
                                html`<option
                                    value=${op.value}
                                    ?selected=${op.value === currentValue}
                                >
                                    ${op.label}
                                </option>`,
                        )}
                    </select>
                </div>
            `;
        }

        if (field.type === 'combobox') {
            // field.key === 'entity'
            return html`
                <div class="condition-field">
                    <ha-ws-entity-selector
                        stacked
                        .label=${field.label}
                        .value=${freshCondition.entity || (field as ComboboxFieldDef).default || ''}
                        .items=${(field as ComboboxFieldDef).items ?? []}
                        @value-changed=${(e: Event) => {
                            const val = (e as CustomEvent).detail
                                .value as string;
                            const current =
                                (
                                    getConditionAtPath(
                                        this._internalConditions,
                                        path,
                                    ) as BaseCondition
                                )?.entity ?? '';
                            if (val === current) return;
                            this._updateCondition(path, { entity: val });
                        }}
                    ></ha-ws-entity-selector>
                </div>
            `;
        }

        if (field.type === 'typed-input') {
            if (field.key === 'entity') {
                return html`
                    <div class="condition-field">
                        <label>${field.label}</label>
                        <ha-ws-typed-input
                            .types=${field.types}
                            .type=${'str'}
                            .value=${freshCondition.entity || field.default || ''}
                            @value-changed=${(e: Event) => {
                                const detail = (e as CustomEvent).detail as {
                                    type: string;
                                    value: string;
                                };
                                this._updateCondition(path, {
                                    entity: detail.value,
                                });
                            }}
                        ></ha-ws-typed-input>
                    </div>
                `;
            }

            if (field.key === 'property') {
                return html`
                    <div class="condition-field">
                        <label>${field.label}</label>
                        <ha-ws-typed-input
                            .types=${field.types}
                            .type=${freshCondition.propertyType || field.defaultType || field.types[0]}
                            .value=${freshCondition.property || field.default || ''}
                            @value-changed=${(e: Event) => {
                                const detail = (e as CustomEvent).detail as {
                                    type: string;
                                    value: string;
                                };
                                this._updateCondition(path, {
                                    property: detail.value,
                                    propertyType: detail.type,
                                });
                            }}
                        ></ha-ws-typed-input>
                    </div>
                `;
            }

            // key === 'value'
            const val = freshCondition.values?.[0] ?? {
                value: field.default || '',
                valueType: field.defaultType || 'str',
            };
            return html`
                <div class="condition-field">
                    <label>${field.label}</label>
                    <ha-ws-typed-input
                        .types=${field.types}
                        .type=${val.valueType}
                        .value=${val.value}
                        @value-changed=${(e: Event) => {
                            const detail = (e as CustomEvent).detail as {
                                type: string;
                                value: string;
                            };
                            const cur = getConditionAtPath(
                                this._internalConditions,
                                path,
                            ) as BaseCondition;
                            if (cur?.values?.length) {
                                this._updateValue(
                                    path,
                                    0,
                                    'value',
                                    detail.value,
                                );
                                this._updateValue(
                                    path,
                                    0,
                                    'valueType',
                                    detail.type,
                                );
                            } else {
                                this._updateCondition(path, {
                                    values: [
                                        {
                                            value: detail.value,
                                            valueType: detail.type,
                                        },
                                    ],
                                });
                            }
                        }}
                    ></ha-ws-typed-input>
                </div>
            `;
        }

        return html``;
    }

    /** Legacy rendering for ConditionTypes that don't define a fields schema. */
    private _renderLegacyConditionFields(
        freshCondition: BaseCondition,
        path: ConditionPath,
        selectedType: ConditionType | undefined,
    ): TemplateResult {
        const showProperty =
            selectedType?.properties && selectedType.properties.length > 0;
        const logicOptions =
            selectedType?.logicOperators ||
            LOGIC_OPERATORS.map((op) => op.value);
        const requiredValueCount = this._getRequiredValueCount(
            freshCondition.logic || 'is',
        );
        const supportsMultipleValues = requiredValueCount === -1;

        return html`
            ${
                showProperty
                    ? html`
                          <div class="condition-field">
                              <label>Property</label>
                              ${
                                  (selectedType?.properties?.length ?? 0) === 1
                                      ? html`<input
                                            type="text"
                                            .value=${live(freshCondition.property || '')}
                                            @input=${(e: Event) => {
                                                const target =
                                                    e.target as HTMLInputElement;
                                                this._updateProperty(
                                                    path,
                                                    target.value,
                                                );
                                            }}
                                        />`
                                      : html`
                                            <select
                                                @change=${(e: Event) => {
                                                    const target =
                                                        e.target as HTMLSelectElement;
                                                    this._updateCondition(
                                                        path,
                                                        {
                                                            property:
                                                                target.value,
                                                        },
                                                    );
                                                }}
                                            >
                                                ${(
                                                    selectedType?.properties ??
                                                    []
                                                ).map(
                                                    (prop) =>
                                                        html`<option
                                                            value=${prop}
                                                            ?selected=${prop === freshCondition.property}
                                                        >
                                                            ${prop}
                                                        </option>`,
                                                )}
                                            </select>
                                        `
                              }
                          </div>
                      `
                    : ''
            }

            <div class="condition-field">
                <label>Logic</label>
                <select
                    @change=${(e: Event) => {
                        const target = e.target as HTMLSelectElement;
                        const newLogic = target.value;
                        const adjustedValues = this._adjustValuesForLogic(
                            freshCondition,
                            newLogic,
                        );
                        this._updateCondition(path, {
                            logic: newLogic,
                            values: adjustedValues,
                        });
                    }}
                >
                    ${LOGIC_OPERATORS.filter((op) =>
                        logicOptions.includes(op.value),
                    ).map(
                        (op) =>
                            html`<option
                                value=${op.value}
                                ?selected=${op.value === (freshCondition.logic || 'is')}
                            >
                                ${op.label}
                            </option>`,
                    )}
                </select>
            </div>

            <div class="values-container">
                <label
                    >Value${requiredValueCount > 1 || supportsMultipleValues ? 's' : ''}</label
                >
                ${(freshCondition.values || []).map(
                    (val, index) => html`
                        <div class="value-row">
                            <ha-ws-typed-input
                                .types=${VALUE_TYPES.map((t) => t.value)}
                                .type=${val.valueType}
                                .value=${val.value}
                                @value-changed=${(e: Event) => {
                                    const detail = (e as CustomEvent)
                                        .detail as {
                                        type: string;
                                        value: string;
                                    };
                                    this._updateValue(
                                        path,
                                        index,
                                        'value',
                                        detail.value,
                                    );
                                    this._updateValue(
                                        path,
                                        index,
                                        'valueType',
                                        detail.type,
                                    );
                                }}
                            ></ha-ws-typed-input>
                            ${
                                supportsMultipleValues &&
                                (freshCondition.values?.length || 0) > 1
                                    ? html`
                                          <button
                                              class="btn btn-icon btn-danger btn-small"
                                              @click=${() => this._removeValue(path, index)}
                                          >
                                              ✕
                                          </button>
                                      `
                                    : ''
                            }
                        </div>
                    `,
                )}
                ${
                    supportsMultipleValues
                        ? html`
                              <button
                                  class="btn btn-small"
                                  @click=${() => this._addValue(path)}
                              >
                                  + Add Value
                              </button>
                          `
                        : ''
                }
            </div>
        `;
    }

    /**
     * Renders a base condition (non-logical).
     * Uses schema-driven field rendering when ConditionType.fields is defined;
     * falls back to legacy property/logic/value layout otherwise.
     */
    private _renderBaseCondition(
        condition: BaseCondition,
        path: ConditionPath,
    ): TemplateResult {
        // Always get the fresh condition from _internalConditions to avoid stale data
        const freshCondition = getConditionAtPath(
            this._internalConditions,
            path,
        ) as BaseCondition;

        if (!freshCondition) return html``;

        const selectedType = this.conditionTypes.find(
            (t) => t.value === freshCondition.condition,
        );
        const conditionId = freshCondition.id ?? '';

        const rowClasses = {
            'condition-row': true,
            'recently-inserted': freshCondition.id === this._justInsertedId,
        };

        return html`
            <div
                class=${classMap(rowClasses)}
                data-condition-id="${conditionId}"
            >
                <div class="condition-header">
                    <div class="condition-type-label">
                        ${selectedType?.label || freshCondition.condition}
                    </div>
                    <div style="display: flex; align-items: center; gap: 4px;">
                        <span class="drag-handle" title="Drag to move">
                            ⋮⋮
                        </span>
                        <div style="position: relative;">
                            <button
                                class="menu-button"
                                data-menu-anchor
                                data-menu-path="${path.join('-')}"
                                @click=${(e: Event) => {
                                    e.stopPropagation();
                                    this._toggleMenu(path, e);
                                }}
                                title="More options"
                            >
                                ⋮
                            </button>
                        </div>
                    </div>
                </div>

                <div class="condition-content">
                    ${
                        selectedType?.fields
                            ? selectedType.fields.map((field) =>
                                  this._renderField(
                                      field,
                                      path,
                                      freshCondition,
                                  ),
                              )
                            : this._renderLegacyConditionFields(
                                  freshCondition,
                                  path,
                                  selectedType,
                              )
                    }
                </div>
            </div>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'ha-ws-conditions-editor': HaConditionsEditor;
    }
}

defineElement('ha-ws-conditions-editor', HaConditionsEditor);
