import '../HaPropertyCombobox/HaPropertyCombobox.js';
import '../HaSelector/HaEntitySelector.js';
import '../NRMenu/NRMenu.js';
import '../NRSelect/NRSelect.js';
import '../NRTypedInput/NRTypedInput.js';

import { isNullCheck } from '@ha-websocket/migrations';
import {
    css,
    html,
    LitElement,
    nothing,
    type PropertyValues,
    type TemplateResult,
} from 'lit';
import { property, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { live } from 'lit/directives/live.js';
import { repeat } from 'lit/directives/repeat.js';
import Sortable from 'sortablejs';

import {
    CASTS,
    type ComparisonFieldDef,
    comparisonOperators,
    type ConditionFieldDef,
    type ConditionType,
    findType,
    isOffered,
    operatorValueCount,
    resolveConditionTypes,
} from '../../utils/condition-types.js';
import {
    appendCondition,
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
    isLogicalCondition,
    type LogicalCondition,
    moveCondition,
    removeIds,
    updateConditionAtPath,
} from '../../utils/condition-utils.js';
import { defineElement } from '../../utils/define-element.js';
import { FIXED_VALUE } from '../../utils/field-schema.js';
import { focusControl, sourceItems } from '../../utils/field-sources.js';
import { t } from '../../utils/translate.js';
import type { MenuItem, MenuSelectDetail } from '../NRMenu/NRMenu.js';
import type { TypedInputType } from '../NRTypedInput/NRTypedInput.js';

export type {
    BuiltinConditionType,
    ConditionFieldDef,
    ConditionType,
} from '../../utils/condition-types.js';
// what a node editor's validation needs, from the module it imports
export {
    contextConditionType,
    CURRENT_STATE,
    GET_ENTITIES_VALUE_TYPES,
    getEntitiesConditionTypes,
    isValidConditions,
} from '../../utils/condition-types.js';

/** Value types a picked ID can't have. */
const UNPICKABLE_TYPES = ['num', 'bool', 're'];

/** What a typed input reports. */
type TypedValue = { type: string; value: string };

// msg is for the nodes that evaluate a message; others pass their own types
const DEFAULT_VALUE_TYPES = [
    'str',
    'num',
    'bool',
    'msg',
    'flow',
    'global',
    'jsonata',
];

const EXPRESSION_TYPES = ['jsonata'];

const GROUP_OPERATORS = ['and', 'or', 'not'] as const;

const CAST_LABELS: Record<string, string> = {
    raw: 'conditions.cast.raw',
    string: 'common.string',
    number: 'common.number',
    boolean: 'common.boolean',
    ha_boolean: 'conditions.cast.ha_boolean',
};

type MenuAction =
    'addCast' | 'duplicate' | 'copy' | 'cut' | 'paste' | 'delete' | 'deleteAll';

/** The one menu open in the editor: a ⋮ button's, or an Add Condition's. */
interface OpenMenu {
    kind: 'actions' | 'add';
    path: ConditionPath;
    anchor: HTMLElement;
    focus: 'first' | 'last';
}

/**
 * A recursive editor for a tree of and/or/not groups and conditions, stored as
 * the events: state node stores it. Conditions move between groups by drag and
 * drop (Sortable.js).
 *
 * Condition types are schemas: `conditionTypes` takes the built-in names
 * (`entity`, `context`, `jsonata`) or full `ConditionType` objects, and
 * `valueTypes` the types a value can have. `server-id` feeds the entity picker
 * and the property suggestions. `node-entity-id` is the one entity a node is set
 * to read: the property field of a type with no entity field of its own
 * suggests only its properties, or those of every entity when it is empty or
 * names no known entity, such as a mustache template. A select field holds a
 * state or a property from a fixed list; with one option it has no control, and
 * new conditions store that option. A comparison field can have its own
 * operators and value types, as get entities' types do
 * (`getEntitiesConditionTypes()` and `GET_ENTITIES_VALUE_TYPES`). A node editor
 * validates the stored tree with `isValidConditions(root, types)`.
 *
 * The editors share a clipboard. Paste is disabled where the copied condition,
 * or anything in it, uses a condition type, state choice, Context source,
 * operator or value type the instance doesn't offer. A type with no state choice offers the
 * current state only.
 *
 * `getValues()`, `setValues()` and `value` work with jQuery's `.val()`.
 *
 * Tag: `<ha-ws-conditions-editor>`
 *
 * @fires conditions-changed - `{conditions}`, without the internal ids
 */
export class HaConditionsEditor extends LitElement {
    // Shared clipboard across all instances for cross-component copy/paste
    private static _sharedClipboard: {
        condition: ConditionNode;
        action: 'copy' | 'cut';
    } | null = null;

    /**
     * The types this instance offers: built-in names (`entity`, `context`,
     * `jsonata`) or full types of the node's own.
     */
    @property({ type: Array }) conditionTypes: (string | ConditionType)[] = [
        'entity',
        'context',
        'jsonata',
    ];

    /** The typed input types of the values; a new value takes the first. */
    @property({ type: Array }) valueTypes: (string | TypedInputType)[] =
        DEFAULT_VALUE_TYPES;

    /** The server config whose entities and properties are suggested. */
    @property({ attribute: 'server-id' }) serverId = '';
    /** The node entity, which types with no entity field of their own test. */
    @property({ attribute: 'node-entity-id' }) nodeEntityId = '';
    @property({ type: Object }) conditions?: ConditionNode;

    /**
     * jQuery .val() compatibility — get/set conditions as an object. It reads
     * the tree as edited, not the `conditions` the editor was given.
     */
    get value(): ConditionNode | undefined {
        this._applyConditions();
        if (!this.conditions && !this._internalConditions.conditions.length) {
            return undefined;
        }
        return this.getConditions();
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
    @state() private _menu: OpenMenu | null = null;
    // Leaves given a cast field that have no cast picked yet, by id
    @state() private _addedCasts: ReadonlySet<string> = new Set();
    private _appliedConditions?: ConditionNode;
    // Resolved once: a typed input rebuilds its lists when given new types
    private _types: ConditionType[] = [];
    private _sortableInstances: Map<string, Sortable> = new Map();

    static styles = css`
        /* ===== Base Styles ===== */
        :host {
            display: block;
            /* A tight label over each field, as in HaTargetList's rows */
            --nrwc-stacked-label-line-height: 14px;
            --nrwc-stacked-label-gap: 2px;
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
            margin-bottom: 6px;
            padding-left: 8px;
            align-items: center;
        }

        .logical-group.bare {
            border: none;
            margin: 0;
            background: none;
        }

        .logical-group.bare > .actions {
            margin-bottom: 0;
            padding-left: 0;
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
            gap: 6px;
            padding: 6px 8px;
            background: var(--nrwc-background-subtle, #f7f7f7);
            border: 1px solid var(--nrwc-border-color-subtle, #dddddd);
            border-radius: 3px;
            margin: 6px 8px;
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
            gap: 6px;
            min-width: 0;
            width: 100%;
        }

        /* Fields share a row and wrap when the editor is narrow */
        .field-row {
            display: flex;
            flex-wrap: wrap;
            align-items: flex-start;
            gap: 6px;
            min-width: 0;
        }

        .condition-field {
            display: flex;
            flex-direction: column;
            gap: var(--nrwc-stacked-label-gap);
            flex: 1 1 180px;
            min-width: 0;
            overflow: hidden;
        }

        .condition-field.choice {
            flex: 0 1 100px;
        }

        /* The picker shows a name and an id, so it has a line to itself */
        .condition-field.entity {
            flex-basis: 100%;
        }

        /* As wide as its longest option; the values take the rest */
        .condition-field.operator {
            flex: 0 1 auto;
        }

        .condition-field.cast {
            flex: 0 1 130px;
        }

        .field-row > .full {
            flex-basis: 100%;
        }

        .condition-field label,
        .values-container > label {
            font-size: 11px;
            color: var(--nrwc-text-color-placeholder, #666);
            font-weight: 500;
            line-height: var(--nrwc-stacked-label-line-height);
        }

        .condition-field select {
            padding: 0 8px;
            height: 34px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 3px;
            font-size: 13px;
            font-family: inherit;
            box-sizing: border-box;
            min-width: 0;
        }

        .condition-type-label {
            font-weight: 600;
            color: var(--nrwc-text-color-placeholder, #666);
            font-size: 12px;
            text-transform: uppercase;
        }

        .values-container {
            display: flex;
            flex-direction: column;
            gap: 4px;
            flex: 1 1 180px;
            min-width: 0;
            overflow: hidden;
        }

        /* Only the label is pulled in; the values keep their space */
        .values-container > label {
            margin-bottom: calc(var(--nrwc-stacked-label-gap) - 4px);
        }

        .value-row {
            display: flex;
            align-items: center;
            gap: 6px;
            min-width: 0;
        }

        .value-row ha-ws-typed-input,
        .value-row ha-ws-entity-selector {
            flex: 1 1 0%;
            min-width: 0;
        }

        .value-row > .source::part(button) {
            background: var(--nrwc-background-subtle, #f7f7f7);
        }

        .value-row > .source::part(button):hover {
            background: var(--nrwc-background-hover, #e6e6e6);
        }

        ha-ws-menu.add-menu::part(item) {
            min-width: 200px;
        }

        /* ===== Buttons ===== */
        .btn {
            padding: 6px 12px;
            border: 1px solid var(--nrwc-border-color, #ccc);
            border-radius: 3px;
            background: var(--nrwc-button-background, #efefef);
            color: var(--nrwc-text-color, #333);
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
            /* The glyph's fallback font must not set the row height */
            line-height: 1;
            padding: 0 8px;
            color: var(--nrwc-text-color-placeholder, #666);
            display: flex;
            align-items: center;
            user-select: none;
            margin-right: 8px;
            transition: color 0.15s ease;
        }
        .drag-handle:hover {
            color: var(--nrwc-text-color, #333);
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
            background: var(--nrwc-background-hover, #e6e6e6);
        }

        .sortable-drag {
            opacity: 0 !important;
        }

        /* second definition removed - consolidated above */

        /* ===== Menus ===== */
        .menu-button {
            position: relative;
            /* The glyph's fallback font must not set the row height */
            line-height: 1;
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

        @media (max-width: 480px) {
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
    }

    connectedCallback() {
        super.connectedCallback();
        this._applyConditions();
        // Disconnecting destroyed the Sortables, and an unchanged tree does not
        // render again. The first connect has nothing rendered yet.
        if (this.hasUpdated) {
            this._initializeAllSortables(this._internalConditions, []);
        }
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this._sortableInstances.forEach((instance) => instance.destroy());
        this._sortableInstances.clear();
    }

    // ===== Helper Methods =====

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
    willUpdate(changed: PropertyValues) {
        if (changed.has('conditionTypes')) {
            this._types = resolveConditionTypes(this.conditionTypes);
        }
        this._applyConditions();
    }

    /** Takes a `conditions` the host has set since the last call. */
    private _applyConditions() {
        const { conditions } = this;
        if (conditions === this._appliedConditions) return;
        this._appliedConditions = conditions;
        if (conditions && !this._isCurrentTree(conditions)) {
            this._internalConditions = ensureIds(
                conditions,
            ) as LogicalCondition;
        }
    }

    // A host that binds `conditions` hands back what was just emitted. Taking it
    // would give every row a new id, rebuilding them and dropping focus.
    private _isCurrentTree(conditions: ConditionNode): boolean {
        return (
            JSON.stringify(removeIds(conditions)) ===
            JSON.stringify(this.getConditions())
        );
    }

    updated(changedProperties: PropertyValues) {
        // Initialize Sortable for all logical groups after rendering
        if (changedProperties.has('_internalConditions')) {
            this._destroyStaleSortables();
            this._initializeAllSortables(this._internalConditions, []);
        }
    }

    // Drops the Sortables whose path no longer points at their list. This runs
    // before new ones are made, so that destroying an old instance can't
    // detach a new one on the same element.
    private _destroyStaleSortables() {
        this._sortableInstances.forEach((instance, pathKey) => {
            const container = this.shadowRoot?.querySelector(
                `[data-sortable-path="${pathKey}"]`,
            );
            if (container === instance.el) return;
            instance.destroy();
            this._sortableInstances.delete(pathKey);
        });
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
     * Updates a condition at path with partial updates; a key updated to
     * `undefined` is removed.
     */
    private _updateCondition(
        path: ConditionPath,
        updates: Partial<BaseCondition> | Partial<LogicalCondition>,
    ) {
        const updated = updateConditionAtPath(
            this._internalConditions,
            path,
            (node) => {
                const next: Record<string, unknown> = { ...node, ...updates };
                for (const [key, value] of Object.entries(updates)) {
                    if (value === undefined) delete next[key];
                }
                return next as unknown as ConditionNode;
            },
        );
        this._internalConditions = updated as LogicalCondition;
        this.requestUpdate();
        this._emitChange();
    }

    // ===== Condition Picker Methods =====

    /**
     * Adds a new condition of the specified type
     * @param path The path where to add the condition
     * @param conditionType The type of condition to create
     */
    private _addConditionOfType(path: ConditionPath, conditionType: string) {
        const type = findType(this._types, conditionType);
        const condition: Record<string, unknown> = {
            id: generateId(),
            condition: conditionType,
        };
        for (const field of type?.fields ?? []) {
            Object.assign(condition, this._initialKeys(field));
        }

        // Add condition to the selected group if the target is a logical group
        if (getLogicalGroupAtPath(this._internalConditions, path)) {
            this._addConditionAtPath(
                path,
                this._withOfferedOperator(
                    condition as unknown as BaseCondition,
                ),
            );
        }
    }

    /** The stored keys a field gives a new condition. */
    private _initialKeys(field: ConditionFieldDef): Partial<BaseCondition> {
        switch (field.type) {
            case 'select':
                return {
                    [field.key]: field.default ?? field.options[0]?.value ?? '',
                };
            case 'entity':
                return { entity: '' };
            case 'property':
                return { property: field.default ?? '' };
            case 'typed-property':
                return { property: '', propertyType: field.types[0] };
            case 'comparison':
                return {
                    operator: comparisonOperators(field)[0].value,
                    values: [this._newValue(field)],
                };
            case 'expression':
                return { expression: '' };
        }
    }

    /** The condition with an operator it is offered. */
    private _withOfferedOperator(condition: BaseCondition): BaseCondition {
        const field = this._comparisonOf(condition);
        const operator =
            field?.replacedOperators?.(condition)[condition.operator ?? ''];
        return operator
            ? {
                  ...condition,
                  operator,
                  values: this._valuesFor(operator, condition),
              }
            : condition;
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
        this._internalConditions = appendCondition(
            this._internalConditions,
            path,
            newCondition,
        ) as LogicalCondition;
        this.requestUpdate();
        this._emitChange();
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

    /**
     * Empties the tree. The root's operator goes back to `and`, as its select
     * is hidden while the tree is empty.
     */
    private _deleteAllConditions() {
        this._internalConditions = {
            ...this._internalConditions,
            condition: 'and',
            conditions: [],
        };
        this._emitChange();
    }

    // ===== Value Management =====

    /** The comparison field of a condition's type, if it has one. */
    private _comparisonOf({
        condition,
    }: BaseCondition): ComparisonFieldDef | undefined {
        return findType(this._types, condition)?.fields.find(
            (field) => field.type === 'comparison',
        );
    }

    private _valueTypesOf(field?: ComparisonFieldDef) {
        return field?.valueTypes ?? this.valueTypes;
    }

    private _newValue(field?: ComparisonFieldDef): ConditionValue {
        const [type = 'str'] = this._valueTypesOf(field);
        return {
            value: '',
            valueType: typeof type === 'string' ? type : type.value,
        };
    }

    private _padValues(
        values: ConditionValue[],
        length: number,
        field?: ComparisonFieldDef,
    ): ConditionValue[] {
        const missing = Math.max(0, length - values.length);
        return [
            ...values,
            ...Array.from({ length: missing }, () => this._newValue(field)),
        ];
    }

    /**
     * The values with a row: the stored ones, padded to what the operator
     * needs. An operator that takes none has no rows.
     */
    private _shownValues(condition: BaseCondition): ConditionValue[] {
        const { operator = '', values = [] } = condition;
        const field = this._comparisonOf(condition);
        const count = operatorValueCount(operator, field);
        if (count === 0) return [];
        return this._padValues(
            values,
            count === 'many' ? 1 : (count ?? 0),
            field,
        );
    }

    private _pickerOf(operator: string, field?: ComparisonFieldDef) {
        return comparisonOperators(field).find(
            ({ value }) => value === operator,
        )?.picker;
    }

    /** The values to store when the user picks `operator`. */
    private _valuesFor(
        operator: string,
        condition: BaseCondition,
    ): ConditionValue[] {
        const { values = [] } = condition;
        const field = this._comparisonOf(condition);
        const count = operatorValueCount(operator, field);
        if (count === undefined) return values;
        if (count === 'many') return this._padValues(values, 1, field);
        const kept = this._padValues(values.slice(0, count), count, field);
        if (!this._pickerOf(operator, field)) return kept;
        return kept.map((entry) =>
            UNPICKABLE_TYPES.includes(entry.valueType)
                ? this._newValue(field)
                : entry,
        );
    }

    private _freshLeaf(path: ConditionPath): BaseCondition {
        return getConditionAtPath(
            this._internalConditions,
            path,
        ) as BaseCondition;
    }

    // ===== Sortable.js Integration =====

    /**
     * Initialize Sortable.js for a logical group's condition list
     * @param path Path to the logical group
     */
    private _initSortable(path: ConditionPath) {
        // Wait for next frame to ensure DOM is ready
        requestAnimationFrame(() => {
            // Disconnected since this was scheduled
            if (!this.isConnected) return;

            const pathKey = this._pathToString(path);
            const selector = `[data-sortable-path="${pathKey}"]`;
            const container = this.shadowRoot?.querySelector(selector);

            if (!container) return;

            this._sortableInstances.get(pathKey)?.destroy();

            const sortable = new Sortable(container as HTMLElement, {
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
                    toContainer.classList.add('sortable-drag-over');
                    // Add an explicit class when container is empty so UI can show clear drop area
                    toContainer.classList.toggle(
                        'sortable-drag-over-empty',
                        !!toContainer.querySelector('.empty-state'),
                    );
                    // Remove class from previous container when leaving
                    const fromContainer = evt.from;
                    if (fromContainer && fromContainer !== toContainer) {
                        fromContainer.classList.remove('sortable-drag-over');
                        fromContainer.classList.remove(
                            'sortable-drag-over-empty',
                        );
                    }
                    return true;
                },
                onStart: (_evt) => {
                    // Close editor-level floating menus when a drag starts to prevent errors
                    this._closeMenu();
                },

                // A drop into another list; onEnd fires for it too
                onAdd: (evt) => this._onDrop(evt),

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

                    // A reorder within one list
                    if (evt.from === evt.to && evt.oldIndex !== evt.newIndex) {
                        this._onDrop(evt);
                    }
                },
            });

            this._sortableInstances.set(pathKey, sortable);
        });
    }

    /** Makes the move Sortable showed, in the tree. */
    private _onDrop(evt: Sortable.SortableEvent) {
        const { from, to, item } = evt;
        const listPath = (list: HTMLElement) =>
            this._parsePathString(
                list.getAttribute('data-sortable-path') || '',
            );
        // Sortable always sets both on a drop
        const sourcePath = [...listPath(from), evt.oldIndex!];
        const updated = moveCondition(
            this._internalConditions,
            sourcePath,
            listPath(to),
            evt.newIndex!,
        );
        if (updated === this._internalConditions) {
            // The tree was replaced while its row was being dragged
            console.error('onDrop: cannot move the condition at', sourcePath);
            return;
        }
        const movedId = getConditionAtPath(
            this._internalConditions,
            sourcePath,
        )!.id as string;

        // Remove the DOM node Sortable moved so Lit re-renders it
        this.updateComplete.then(() => item.remove());

        // Force Lit to re-render by regenerating all IDs
        const ids = this._applyRegeneratedIds(updated);

        this.requestUpdate();
        this._emitChange();
        // Mark newly inserted for visual animation
        this._justInsertedId = ids.get(movedId) as string;
        clearTimeout(this._justInsertedClearTimeout as number);
        this._justInsertedClearTimeout = window.setTimeout(() => {
            this._justInsertedId = null;
            this.requestUpdate();
            this._justInsertedClearTimeout = null;
        }, 420);

        if (from !== to) {
            // Add a short-lived visual placeholder in the destination container
            to.classList.add('post-drop');
            window.setTimeout(() => to.classList.remove('post-drop'), 300);
        }
    }

    /**
     * Gives the tree fresh internal IDs for a clean re-render after Sortable
     * moved DOM nodes. Returns the old-to-new ID map so state already keyed by
     * the old IDs (the drop highlight and unpicked cast fields) follows its
     * conditions.
     */
    private _applyRegeneratedIds(updated: ConditionNode): Map<string, string> {
        const regenerate = (
            node: ConditionNode,
        ): { node: ConditionNode; ids: Map<string, string> } => {
            const id = generateId();
            const ids = new Map<string, string>([[node.id as string, id]]);
            if (!isLogicalCondition(node)) {
                return { node: { ...node, id }, ids };
            }
            const children = node.conditions.map(regenerate);
            for (const child of children) {
                for (const [oldId, newId] of child.ids) {
                    ids.set(oldId, newId);
                }
            }
            return {
                node: {
                    ...node,
                    id,
                    conditions: children.map((child) => child.node),
                },
                ids,
            };
        };

        const { node, ids } = regenerate(updated);
        this._internalConditions = node as LogicalCondition;
        this._addedCasts = new Set(
            [...this._addedCasts]
                .map((id) => ids.get(id))
                .filter(Boolean) as string[],
        );
        this.requestUpdate('_internalConditions');
        return ids;
    }

    private _insertConditionAfterPath(
        path: number[],
        newCondition: ConditionNode,
    ) {
        const updated = insertConditionAfterPath(
            this._internalConditions,
            path,
            newCondition,
        );
        this._internalConditions = updated as LogicalCondition;
        this.requestUpdate();
        this._emitChange();
    }

    // ===== Context Menu Methods =====

    private _openMenu(
        kind: OpenMenu['kind'],
        path: ConditionPath,
        anchor: HTMLElement,
        focus: OpenMenu['focus'] = 'first',
    ) {
        this._menu = { kind, path, anchor, focus };
    }

    private _toggleMenu(kind: OpenMenu['kind'], path: ConditionPath, e: Event) {
        const anchor = e.currentTarget as HTMLElement;
        if (this._menu?.anchor === anchor) this._closeMenu();
        else this._openMenu(kind, path, anchor);
    }

    // Enter and Space reach the button as a click
    private _onTriggerKeydown(
        kind: OpenMenu['kind'],
        path: ConditionPath,
        e: KeyboardEvent,
    ) {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        this._openMenu(
            kind,
            path,
            e.currentTarget as HTMLElement,
            e.key === 'ArrowUp' ? 'last' : 'first',
        );
    }

    private _closeMenu() {
        this._menu = null;
    }

    private _menuItems(menu: OpenMenu): MenuItem[] {
        if (menu.kind === 'add') {
            return this._types.map(({ value, label }) => ({
                value,
                label,
            }));
        }
        const isRoot = menu.path.length === 0;
        const item = (
            value: MenuAction,
            extra?: Partial<MenuItem>,
        ): MenuItem => ({
            value,
            label: t(`menu.${value}`),
            ...extra,
        });
        return [
            ...(this._canAddCast(menu.path) ? [item('addCast')] : []),
            ...(isRoot ? [] : [item('duplicate')]),
            item('copy'),
            ...(isRoot ? [] : [item('cut')]),
            ...(HaConditionsEditor._sharedClipboard
                ? [item('paste', this._pasteRestriction())]
                : []),
            ...(isRoot ? [] : [item('delete', { danger: true })]),
            // An empty root still has a menu when there is something to paste
            ...(isRoot && this._internalConditions.conditions.length
                ? [item('deleteAll', { danger: true })]
                : []),
        ];
    }

    /** Why what is on the clipboard can't be pasted here, if it can't. */
    private _pasteRestriction(): Partial<MenuItem> | undefined {
        const clipboard = HaConditionsEditor._sharedClipboard;
        return !clipboard ||
            isOffered(clipboard.condition, this._types, this.valueTypes)
            ? undefined
            : { disabledReason: t('menu.pasteUnsupported') };
    }

    /**
     * Gives the leaves of a pasted tree the fixed choices they lack, as one
     * copied from a node without the choice does.
     */
    private _withChoices(node: ConditionNode): ConditionNode {
        if (isLogicalCondition(node)) {
            return {
                ...node,
                conditions: node.conditions.map((c) => this._withChoices(c)),
            };
        }
        // Paste is disabled for a type the node doesn't offer
        const { fields } = findType(this._types, node.condition)!;
        return Object.assign(
            {},
            ...fields
                .filter((field) => field.type === 'select')
                .map((field) => this._initialKeys(field)),
            node,
        ) as BaseCondition;
    }

    private _onMenuSelect(e: CustomEvent<MenuSelectDetail>) {
        e.stopPropagation();
        if (!this._menu) return;
        const { kind, path } = this._menu;
        const { value } = e.detail;
        this._closeMenu();
        if (kind === 'add') {
            this._addConditionOfType(path, value);
            return;
        }
        switch (value as MenuAction) {
            case 'addCast':
                this._addCast(path);
                break;
            case 'duplicate':
                this._duplicateCondition(path);
                break;
            case 'copy':
                this._copyCondition(path);
                break;
            case 'paste':
                this._pasteCondition(path);
                break;
            case 'cut':
                this._cutCondition(path);
                this._focusMenuButton(path.slice(0, -1));
                break;
            case 'delete':
                this._deleteCondition(path);
                this._focusMenuButton(path.slice(0, -1));
                break;
            case 'deleteAll':
                this._deleteAllConditions();
                this._focusMenuButton(path);
                break;
        }
    }

    // ===== Cast =====

    /** A stored cast is applied, so it is always shown. */
    private _showsCast({ id = '', cast }: BaseCondition): boolean {
        return cast !== undefined || this._addedCasts.has(id);
    }

    private _canAddCast(path: ConditionPath): boolean {
        const condition = getConditionAtPath(this._internalConditions, path);
        if (!condition || isLogicalCondition(condition)) return false;

        const type = findType(this._types, condition.condition);
        return (
            !this._showsCast(condition) &&
            !isNullCheck((condition as BaseCondition).operator) &&
            !!type?.fields.some(
                (field) => field.type === 'comparison' && field.cast,
            )
        );
    }

    /** Shows the field; nothing is stored until a cast is picked. */
    private async _addCast(path: ConditionPath) {
        const { id = '' } = this._freshLeaf(path);
        this._addedCasts = new Set([...this._addedCasts, id]);
        await this.updateComplete;
        this.shadowRoot
            ?.getElementById(`${id}-comparison-cast`)
            ?.focus({ preventScroll: true });
    }

    private _pickCast(path: ConditionPath, cast: string) {
        if (!cast) {
            const { id = '' } = this._freshLeaf(path);
            this._addedCasts = new Set(
                [...this._addedCasts].filter((added) => added !== id),
            );
        }
        this._updateCondition(path, { cast: cast || undefined });
    }

    // For when the trigger of the menu went with the condition
    private async _focusMenuButton(path: ConditionPath) {
        await this.updateComplete;
        // An emptied tree has only its add buttons left
        const target =
            this.shadowRoot?.querySelector<HTMLElement>(
                '.logical-group.bare [data-picker-anchor]',
            ) ??
            this.shadowRoot?.querySelector<HTMLElement>(
                `.menu-button[data-menu-path="${this._pathToString(path)}"]`,
            );
        target?.focus({ preventScroll: true });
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
        this._deleteCondition(path);
    }

    /**
     * Copies a condition to clipboard
     */
    private _copyCondition(path: ConditionPath) {
        const condition = getConditionAtPath(this._internalConditions, path);
        if (!condition) return;

        HaConditionsEditor._sharedClipboard = {
            condition: JSON.parse(JSON.stringify(condition)),
            action: 'copy',
        };
    }

    private _pasteCondition(path: number[]) {
        if (!HaConditionsEditor._sharedClipboard) return;

        const pastedCondition = JSON.parse(
            JSON.stringify(HaConditionsEditor._sharedClipboard.condition),
        );

        const newCondition = cloneCondition(this._withChoices(pastedCondition));

        // If the target path is a logical group, add into it; otherwise, paste after the target condition
        const target = getConditionAtPath(this._internalConditions, path);
        if (target && isLogicalCondition(target)) {
            this._addConditionAtPath(path, newCondition);
        } else {
            // Paste after condition
            this._insertConditionAfterPath(path, newCondition);
        }
        // After paste, scroll to the new pasted condition if possible
        const newId = newCondition.id;
        if (newId) {
            // Wait for the component to finish rendering then scroll
            this.updateComplete.then(() => this._scrollToConditionById(newId));
        }
    }

    private _justInsertedId: string | null = null;
    private _justInsertedClearTimeout?: number | null = null;

    // ===== Render Methods =====

    render() {
        return html`
            <div class="conditions-editor">
                ${this._renderCondition(this._internalConditions, [], true)}
            </div>
            ${this._renderMenu()}
        `;
    }

    private _renderMenu(): TemplateResult {
        const menu = this._menu;
        return html`<ha-ws-menu
            class=${menu?.kind === 'add' ? 'add-menu' : ''}
            align=${menu?.kind === 'actions' ? 'end' : 'start'}
            .anchor=${menu?.anchor ?? null}
            .initialFocus=${menu?.focus ?? 'first'}
            .items=${menu ? this._menuItems(menu) : []}
            .open=${!!menu}
            @menu-select=${this._onMenuSelect}
            @popover-close=${this._closeMenu}
        ></ha-ws-menu>`;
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
        // An empty tree takes no room beyond the ways to fill it. It is the
        // same template, so the add buttons keep focus when it fills.
        const bare = isRoot && group.conditions.length === 0;

        const classes = {
            'logical-group': true,
            [group.condition]: true,
            bare,
            'recently-inserted': group.id === this._justInsertedId,
        };

        const headerClasses = {
            'logical-group-header': true,
        };

        const bodyClasses = {
            'logical-group-body': true,
        };

        return html`
      <div class=${classMap(classes)} data-condition-id="${group.id}">
        ${
            bare
                ? nothing
                : html`
                      <div class=${classMap(headerClasses)}>
                          <select
                              aria-label=${t('conditions.group.operator')}
                              @change=${(e: Event) => {
                                  this._updateCondition(path, {
                                      condition: (e.target as HTMLSelectElement)
                                          .value as LogicalCondition['condition'],
                                  });
                              }}
                          >
                              ${GROUP_OPERATORS.map(
                                  (operator) =>
                                      html`<option
                                          value=${operator}
                                          ?selected=${group.condition === operator}
                                      >
                                          ${t(`conditions.group.${operator}`)}
                                      </option>`,
                              )}
                          </select>
                          <span class="spacer"></span>
                          ${html`
                              <div
                                  style="display:flex; align-items:center; gap:8px;"
                              >
                                  ${!isRoot ? html` <span class="drag-handle" title=${t('conditions.dragToMove')}> ⋮⋮ </span> ` : ''}
                                  ${this._renderMenuButton(path)}
                              </div>
                          `}
                      </div>
                  `
        }
        ${
            bare
                ? nothing
                : html`
                      <div
                          class=${classMap(bodyClasses)}
                          data-sortable-path="${path.join('-')}"
                      >
                          ${
                              group.conditions.length === 0
                                  ? html`<div class="empty-state">
                                        ${t('conditions.empty')}
                                    </div>`
                                  : repeat(
                                        group.conditions,
                                        (c) =>
                                            c.id || `fallback-${Math.random()}`,
                                        (c, index) => {
                                            const itemPath = [...path, index];
                                            return this._renderCondition(
                                                c,
                                                itemPath,
                                            );
                                        },
                                    )
                          }
                      </div>
                  `
        }
        <div class="actions">
          ${this._renderAddButtons(path, !bare)}
          ${
              // Its menu stays while there is something to paste
              bare && HaConditionsEditor._sharedClipboard
                  ? this._renderMenuButton(path)
                  : nothing
          }
        </div>
        </div>
      </div>
    `;
    }

    private _renderAddButtons(
        path: ConditionPath,
        offersGroup: boolean,
    ): TemplateResult {
        return html`
            <div style="position: relative; display: inline-block;">
                <button
                    type="button"
                    class="btn btn-small"
                    data-picker-anchor
                    aria-haspopup="menu"
                    aria-expanded="false"
                    @click=${(e: Event) => this._toggleMenu('add', path, e)}
                    @keydown=${(e: KeyboardEvent) =>
                        this._onTriggerKeydown('add', path, e)}
                >
                    ${t('conditions.addCondition')}
                </button>
            </div>
            ${
                offersGroup
                    ? html`<button
                          type="button"
                          class="btn btn-small"
                          @click=${() => this._addLogicalGroup(path)}
                      >
                          ${t('conditions.addGroup')}
                      </button>`
                    : nothing
            }
        `;
    }

    private _renderMenuButton(path: ConditionPath): TemplateResult {
        const name = t('menu.more');
        return html`<button
            type="button"
            class="menu-button"
            data-menu-path=${this._pathToString(path)}
            aria-haspopup="menu"
            aria-expanded="false"
            aria-label=${name}
            title=${name}
            @click=${(e: Event) => this._toggleMenu('actions', path, e)}
            @keydown=${(e: KeyboardEvent) => this._onTriggerKeydown('actions', path, e)}
        >
            ⋮
        </button>`;
    }

    private _renderField(
        field: ConditionFieldDef,
        path: ConditionPath,
        condition: BaseCondition,
    ): TemplateResult {
        const id = `${condition.id}-${field.type}`;
        // A type without an entity field tests the node's own
        const hasEntity = findType(
            this._types,
            condition.condition,
        )?.fields.some(({ type }) => type === 'entity');
        const entityId = hasEntity ? condition.entity : this.nodeEntityId;
        switch (field.type) {
            case 'select':
                // Nothing to choose; a new condition still stores the option
                if (field.options.length === 1) return html`${nothing}`;
                return this._renderSelect(
                    `${id}-${field.key}`,
                    field.label,
                    condition[field.key] ?? '',
                    field.options,
                    (value) =>
                        this._updateCondition(
                            path,
                            this._withOfferedOperator({
                                ...this._freshLeaf(path),
                                [field.key]: value,
                            }),
                        ),
                    field.key === 'state' ? 'choice' : '',
                );
            case 'entity':
                return html`<div class="condition-field entity">
                    <ha-ws-entity-selector
                        stacked
                        .label=${field.label}
                        .serverId=${this.serverId}
                        .value=${condition.entity ?? ''}
                        @value-changed=${(
                            e: CustomEvent<{ value: string }>,
                        ) => {
                            const { value } = e.detail;
                            if (
                                value === (this._freshLeaf(path).entity ?? '')
                            ) {
                                return;
                            }
                            this._updateCondition(path, { entity: value });
                        }}
                    ></ha-ws-entity-selector>
                </div>`;
            case 'property':
                return html`<div class="condition-field">
                    <ha-ws-property-combobox
                        stacked
                        .label=${field.label}
                        .serverId=${this.serverId}
                        .entityId=${entityId ?? ''}
                        .value=${condition.property ?? ''}
                        @value-changed=${(e: CustomEvent<{ value: string }>) =>
                            this._updateCondition(path, {
                                property: e.detail.value,
                            })}
                    ></ha-ws-property-combobox>
                </div>`;
            case 'typed-property':
                return this._renderTypedInput(
                    field.label,
                    field.types,
                    condition.propertyType ?? field.types[0],
                    condition.property ?? '',
                    ({ type, value }) =>
                        this._updateCondition(path, {
                            property: value,
                            propertyType: type,
                        }),
                );
            case 'expression':
                return this._renderTypedInput(
                    field.label,
                    EXPRESSION_TYPES,
                    'jsonata',
                    condition.expression ?? '',
                    ({ value }) =>
                        this._updateCondition(path, { expression: value }),
                    'full',
                );
            case 'comparison':
                return this._renderComparison(id, path, condition);
        }
    }

    /** A value that isn't among the options is shown as it is. */
    private _renderSelect(
        id: string,
        label: string,
        current: string,
        options: { value: string; label: string }[],
        onPick: (value: string) => void,
        width: 'choice' | 'operator' | 'cast' | '',
    ): TemplateResult {
        const known = options.some((o) => o.value === current);
        const offered = known
            ? options
            : [{ value: current, label: current }, ...options];
        return html`<div class="condition-field ${width}">
            <label for=${id}>${label}</label>
            <select
                id=${id}
                @change=${(e: Event) =>
                    onPick((e.target as HTMLSelectElement).value)}
            >
                ${offered.map(
                    (o) =>
                        html`<option
                            value=${o.value}
                            .selected=${live(o.value === current)}
                        >
                            ${o.label}
                        </option>`,
                )}
            </select>
        </div>`;
    }

    private _renderTypedInput(
        label: string,
        types: (string | TypedInputType)[],
        type: string,
        value: string,
        onChange: (detail: TypedValue) => void,
        width = '',
    ): TemplateResult {
        return html`<div class="condition-field ${width}">
            <label
                @click=${(e: Event) => {
                    const input = (e.target as Element).nextElementSibling;
                    (input as HTMLElement | null)?.focus();
                }}
                >${label}</label
            >
            <ha-ws-typed-input
                .label=${label}
                .types=${types}
                .type=${type}
                .value=${value}
                @value-changed=${(
                    e: CustomEvent<{ type: string; value: string }>,
                ) => onChange(e.detail)}
            ></ha-ws-typed-input>
        </div>`;
    }

    private _renderComparison(
        id: string,
        path: ConditionPath,
        condition: BaseCondition,
    ): TemplateResult {
        const operator = condition.operator ?? '';
        const field = this._comparisonOf(condition);
        const replaced = field?.replacedOperators?.(condition) ?? {};
        return html`
            ${this._renderSelect(
                `${id}-operator`,
                t('common.operator'),
                operator,
                // a stored operator keeps its name
                comparisonOperators(field).filter(
                    ({ value }) => value === operator || !replaced[value],
                ),
                (value) =>
                    this._updateCondition(path, {
                        operator: value,
                        values: this._valuesFor(value, this._freshLeaf(path)),
                    }),
                'operator',
            )}
            ${this._renderValues(path, condition)}
            ${
                this._showsCast(condition) && !isNullCheck(operator)
                    ? this._renderSelect(
                          `${id}-cast`,
                          t('conditions.field.cast'),
                          condition.cast ?? '',
                          ['', ...CASTS].map((value) => ({
                              value,
                              label: t(CAST_LABELS[value || 'raw']),
                          })),
                          (value) => this._pickCast(path, value),
                          'cast',
                      )
                    : nothing
            }
        `;
    }

    private _renderValues(
        path: ConditionPath,
        condition: BaseCondition,
    ): TemplateResult | typeof nothing {
        const values = this._shownValues(condition);
        const field = this._comparisonOf(condition);
        const count = operatorValueCount(condition.operator ?? '', field);
        if (values.length === 0 && count !== 'many') return nothing;

        const label = t(
            values.length > 1 || count === 'many'
                ? 'conditions.field.values'
                : 'common.value',
        );
        const change = (next: (values: ConditionValue[]) => ConditionValue[]) =>
            this._updateCondition(path, {
                values: next(this._shownValues(this._freshLeaf(path))),
            });

        if (this._pickerOf(condition.operator ?? '', field)) {
            return this._renderGroupValue(condition, values[0], field, (next) =>
                change(() => [next]),
            );
        }

        // An expression needs the room
        const full = values.some(({ valueType }) =>
            EXPRESSION_TYPES.includes(valueType),
        );
        return html`<div class="values-container ${full ? 'full' : ''}">
            <label>${label}</label>
            ${values.map(
                (val, index) =>
                    html`<div class="value-row">
                        <ha-ws-typed-input
                            .label=${t('common.value')}
                            .types=${this._valueTypesOf(field)}
                            .type=${val.valueType}
                            .value=${val.value}
                            @value-changed=${(e: CustomEvent<TypedValue>) =>
                                change((all) =>
                                    all.map((v, i) =>
                                        i === index
                                            ? {
                                                  value: e.detail.value,
                                                  valueType: e.detail.type,
                                              }
                                            : v,
                                    ),
                                )}
                        ></ha-ws-typed-input>
                        ${
                            count === 'many' && values.length > 1
                                ? html`<button
                                      type="button"
                                      class="btn btn-icon btn-danger btn-small"
                                      aria-label=${t('conditions.removeValue')}
                                      title=${t('conditions.removeValue')}
                                      @click=${() =>
                                          change((all) =>
                                              all.filter((_, i) => i !== index),
                                          )}
                                  >
                                      ✕
                                  </button>`
                                : nothing
                        }
                    </div>`,
            )}
            ${
                count === 'many'
                    ? html`<button
                          type="button"
                          class="btn btn-small"
                          @click=${() =>
                              change((all) => [...all, this._newValue(field)])}
                      >
                          ${t('conditions.addValue')}
                      </button>`
                    : nothing
            }
        </div>`;
    }

    /**
     * A group's ID: an entity picker with a button that says where else the
     * value comes from, or a typed input for those other sources.
     */
    private _renderGroupValue(
        condition: BaseCondition,
        { value, valueType }: ConditionValue,
        field: ComparisonFieldDef | undefined,
        onChange: (value: ConditionValue) => void,
    ): TemplateResult {
        const name = `${condition.id}-group`;
        const types = this._valueTypesOf(field).filter((type) => {
            const id = typeof type === 'string' ? type : type.value;
            return id !== 'str' && !UNPICKABLE_TYPES.includes(id);
        });
        const toSource = (source: string) => {
            onChange({ value: '', valueType: source });
            this.updateComplete.then(() =>
                focusControl(this.shadowRoot!, name),
            );
        };
        const picked = valueType === 'str';
        return html`<div
            class="values-container ${
                EXPRESSION_TYPES.includes(valueType) ? 'full' : ''
            }"
        >
            <label>${t('common.value')}</label>
            <div class="value-row">
                ${
                    picked
                        ? html`<ha-ws-entity-selector
                                  data-control=${name}
                                  stacked
                                  required-attribute="entity_id"
                                  .placeholder=${t('common.value')}
                                  .serverId=${this.serverId}
                                  .value=${value}
                                  @value-changed=${(
                                      e: CustomEvent<{ value: string }>,
                                  ) => {
                                      if (e.detail.value === value) return;
                                      onChange({
                                          value: e.detail.value,
                                          valueType,
                                      });
                                  }}
                              ></ha-ws-entity-selector>
                              <ha-ws-select
                                  class="source"
                                  hide-arrow
                                  .label=${`${t('common.value')}: ${t('fieldForm.source.label')}`}
                                  .items=${this._groupSources(types)}
                                  .value=${FIXED_VALUE}
                                  @value-changed=${(
                                      e: CustomEvent<{ value: string }>,
                                  ) => {
                                      if (e.detail.value !== FIXED_VALUE) {
                                          toSource(e.detail.value);
                                      }
                                  }}
                              ></ha-ws-select>`
                        : html`<ha-ws-typed-input
                              data-control=${name}
                              .label=${t('common.value')}
                              .types=${[
                                  {
                                      value: 'str',
                                      label: t('fieldForm.source.value'),
                                      hasValue: false,
                                  },
                                  ...types,
                              ]}
                              .type=${valueType}
                              .value=${value}
                              @value-changed=${(e: CustomEvent<TypedValue>) => {
                                  const { type } = e.detail;
                                  if (type === 'str') return toSource(type);
                                  onChange({
                                      value: e.detail.value,
                                      valueType: type,
                                  });
                              }}
                          ></ha-ws-typed-input>`
                }
            </div>
        </div>`;
    }

    /** The source button's items: the picker, then the other value types. */
    private _groupSources(types: (string | TypedInputType)[]) {
        const known = sourceItems();
        return [
            ...known.filter((item) => item.value === FIXED_VALUE),
            ...types.map((type) => {
                if (typeof type !== 'string') {
                    return { value: type.value, label: type.label };
                }
                return (
                    known.find((item) => item.value === type) ?? {
                        value: type,
                        label: type,
                    }
                );
            }),
        ];
    }

    /** A leaf; one of a type this instance doesn't have shows its name only. */
    private _renderBaseCondition(
        condition: BaseCondition,
        path: ConditionPath,
    ): TemplateResult {
        // Always get the fresh condition from _internalConditions to avoid stale data
        const freshCondition = this._freshLeaf(path);

        if (!freshCondition) return html``;

        const type = findType(this._types, freshCondition.condition);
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
                        ${type?.label || freshCondition.condition}
                    </div>
                    <div style="display: flex; align-items: center; gap: 4px;">
                        <span
                            class="drag-handle"
                            title=${t('conditions.dragToMove')}
                        >
                            ⋮⋮
                        </span>
                        ${this._renderMenuButton(path)}
                    </div>
                </div>

                <div class="condition-content">
                    ${[false, true].map((comparison) => {
                        const fields = type?.fields.filter(
                            (field) =>
                                (field.type === 'comparison') === comparison,
                        );
                        return fields?.length
                            ? html`<div class="field-row">
                                  ${fields.map((field) =>
                                      this._renderField(
                                          field,
                                          path,
                                          freshCondition,
                                      ),
                                  )}
                              </div>`
                            : nothing;
                    })}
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
