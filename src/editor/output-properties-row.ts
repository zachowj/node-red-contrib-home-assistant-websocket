import '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';

import type { NROutputProperties } from '@ha-websocket/editor-components/components/NROutputProperties/NROutputProperties';

import { element } from './element';
import { outputValueTypes } from './output-value-types';
import { OutputProperty } from './types';

const row = (id: string) => element<NROutputProperties>(id);

/**
 * Fills a node editor's `<ha-ws-output-properties>`, for `oneditprepare`.
 * `extraTypes` names the node's own value types (see `outputValueTypes`).
 */
export function setOutputProperties(
    id: string,
    properties: OutputProperty[] | undefined,
    extraTypes: string[] = [],
): void {
    const outputs = row(id);
    outputs.valueTypes = outputValueTypes(
        extraTypes,
    ) as NROutputProperties['valueTypes'];
    outputs.value = properties as NROutputProperties['value'];
}

/** What the row holds now, for `oneditsave`. */
export function getOutputProperties(id: string): OutputProperty[] {
    return row(id).value;
}
