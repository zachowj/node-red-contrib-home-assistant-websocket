// Editor script of the tray-check node. It imports the whole lib so every
// element is defined; add each new component to the template as it lands.
import '@ha-websocket/editor-components';

import type { EditorRED } from 'node-red';

import { showRowsWhen } from '../../../src/editor/node-red/fields';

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
        showRowsWhen(
            '.tray-check-shown',
            '#tray-check-show',
            (checked) => checked === true,
        );
        input.type = this.valueType;
        input.value = this.value;
    },
    oneditsave: function () {
        const input = valueInput();
        this.value = input.value;
        this.valueType = input.type;
    },
});
