import '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';

import type { NROutputProperties } from '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';

import { element } from './element';
import { type OutputTypeName, outputValueTypes } from './output-value-types';
import { OutputProperty } from './types';

/**
 * Changes what a node editor's `<ha-ws-output-properties>` offers. Its rows
 * stay as they are. `extraTypes` names the node's own value types (see
 * `outputValueTypes`).
 */
export function setOutputTypes(
    id: string,
    extraTypes: OutputTypeName[] = [],
): void {
    element<NROutputProperties>(id).valueTypes = outputValueTypes(
        extraTypes,
    ) as NROutputProperties['valueTypes'];
}

/** For the `outputProperties` default of a node: every row names a property. */
export function validateOutputProperties(value: string): boolean {
    return (
        value == null ||
        (Array.isArray(value) &&
            !value.some((output: OutputProperty) => !output.property))
    );
}
