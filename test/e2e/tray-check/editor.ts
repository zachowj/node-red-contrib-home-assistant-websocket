// Editor script of the tray-check node. It imports the whole lib so every
// element is defined; add each new component to the template as it lands.
import '@ha-websocket/editor-components';

import {
    GET_ENTITIES_VALUE_TYPES,
    getEntitiesConditionTypes,
    type HaConditionsEditor,
} from '@ha-websocket/editor-components';
import type { EditorRED } from 'node-red';

import { bindShowWhen } from '../../../src/editor/node-red/fields';

declare const RED: EditorRED;

interface TrayCheckProperties {
    name: string;
    value: string;
    valueType: string;
    mode: string;
    topic: string;
    initial: boolean;
}

type ValueElement = HTMLElement & { value: string; type: string };

const valueInput = () =>
    document.getElementById('tray-check-input') as ValueElement;

const isUpgraded = (element: Element) => {
    const ctor = customElements.get(element.localName);
    // the light-DOM elements render into themselves
    const { renderRoot } = element as Element & { renderRoot?: Node };
    return !!ctor && element instanceof ctor && !!renderRoot;
};

RED.nodes.registerType<TrayCheckProperties>('tray-check', {
    category: 'e2e',
    color: '#ddd',
    defaults: {
        name: { value: '' },
        value: { value: '' },
        valueType: { value: 'str' },
        // Each validator has a value the spec uses to get Node-RED's mark
        mode: { value: 'get', validate: (value) => value !== 'invalid' },
        topic: { value: '', validate: (value) => value !== 'invalid' },
        initial: { value: false, validate: (value) => value !== true },
    },
    inputs: 1,
    outputs: 1,
    label: function () {
        return this.name || 'tray check';
    },
    oneditprepare: function () {
        const input = valueInput();
        // Recorded for the spec: were the elements already upgraded here?
        for (const element of [
            input,
            ...Array.from(
                document.querySelectorAll('#tray-check-elements > *'),
            ),
        ]) {
            element.setAttribute(
                'data-upgraded-on-prepare',
                String(isUpgraded(element)),
            );
        }
        for (const [id, label] of [['tray-check-compound', 'For']]) {
            (
                document.getElementById(id) as HTMLElement & {
                    label: string;
                }
            ).label = label;
        }
        const search = document.getElementById(
            'tray-check-search',
        ) as HaConditionsEditor;
        search.conditionTypes = getEntitiesConditionTypes();
        search.valueTypes = GET_ENTITIES_VALUE_TYPES;
        search.conditions = {
            condition: 'and',
            conditions: [
                {
                    condition: 'trigger_entity',
                    state: 'new',
                    property: 'entity_id',
                    operator: 'in_group',
                    values: [{ value: 'group.lights', valueType: 'str' }],
                },
                {
                    condition: 'device',
                    property: 'manufacturer',
                    operator: 'in',
                    values: [{ value: 'Acme, Globex', valueType: 'str' }],
                },
                {
                    condition: 'area',
                    property: 'name',
                    operator: 'is',
                    values: [{ value: 'Kitchen', valueType: 'str' }],
                },
                {
                    condition: 'floor',
                    property: 'level',
                    operator: 'is_not_null',
                    values: [],
                },
                {
                    condition: 'label',
                    property: 'name',
                    operator: 'does_not_contain',
                    values: [{ value: 'spare', valueType: 'str' }],
                },
            ],
        };
        bindShowWhen(document.getElementById('dialog-form') as HTMLElement);
        input.type = this.valueType;
        input.value = this.value;
    },
    oneditsave: function () {
        const input = valueInput();
        this.value = input.value;
        this.valueType = input.type;
    },
});
