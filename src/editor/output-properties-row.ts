import '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';

import type { NROutputProperties } from '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';

import { element } from './element';
import { outputValueTypes } from './output-value-types';
import { OutputProperty } from './types';

const row = (id: string) => element<NROutputProperties>(id);

/**
 * Changes what a node editor's `<ha-ws-output-properties>` offers. Its rows
 * stay as they are. `extraTypes` names the node's own value types (see
 * `outputValueTypes`).
 */
export function setOutputTypes(id: string, extraTypes: string[] = []): void {
    row(id).valueTypes = outputValueTypes(
        extraTypes,
    ) as NROutputProperties['valueTypes'];
}

/**
 * Fills a node editor's `<ha-ws-output-properties>`, for `oneditprepare`.
 * `extraTypes` names the node's own value types (see `outputValueTypes`).
 */
export function setOutputProperties(
    id: string,
    properties: OutputProperty[] | undefined,
    extraTypes: string[] = [],
): void {
    setOutputTypes(id, extraTypes);
    row(id).value = properties as NROutputProperties['value'];
}

/** What the row holds now, for `oneditsave`. */
export function getOutputProperties(id: string): OutputProperty[] {
    return row(id).value;
}

/** For the `outputProperties` default of a node: every row names a property. */
export function validateOutputProperties(value: string): boolean {
    return (
        value === undefined ||
        (Array.isArray(value) &&
            !value.some((output: OutputProperty) => !output.property))
    );
}
