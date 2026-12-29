import '@ha-websocket/editor-components/components/FormRow/NRCompoundField';
import '@ha-websocket/editor-components/components/NRTypedInput/NRTypedInput';

import type { NRSelectField } from '@ha-websocket/editor-components/components/FormRow/NRSelectField';

import {
    COMPANION_MIN_VERSION_INPUT_ENTITY,
    ValueIntegrationMode,
} from '../const';
import { element } from './element';
import * as integration from './integration';
import { onFieldChange, showRowsWhen } from './node-red/fields';

/**
 * The value and available rows of the nodes whose entity value Home Assistant
 * and the flow can both set (number, select, text, time), for `oneditprepare`.
 * The rows show only in set mode.
 */
export function setupEntityValueRows(): void {
    showRowsWhen(
        '#value-row, #available-row',
        '#node-input-mode',
        (mode) => mode === ValueIntegrationMode.Set,
    );
    onFieldChange<NRSelectField>('#node-input-mode', (mode) => {
        element<HTMLInputElement>('node-input-inputs').value =
            mode.value === ValueIntegrationMode.Listen ? '0' : '1';
    });

    integration.setupAvailableCompanionWarning(
        COMPANION_MIN_VERSION_INPUT_ENTITY,
    );
}
