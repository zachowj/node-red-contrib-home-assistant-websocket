// The events: state checkbox that keeps For as it was before 1.0
// TODO: Remove in version 2.0
import type { NRCheckbox } from '@ha-websocket/editor-components/components/FormRow/NRCheckbox';

import { element, show } from './element';

/** Shown only on a node that has the option, so it can't be turned on. */
export function setPre1For(id: string, pre1For?: boolean) {
    const checkbox = element<NRCheckbox>(id);
    checkbox.checked = !!pre1For;
    show(checkbox, !!pre1For);
}

/** `undefined`, which removes the option, unless the checkbox is checked. */
export const getPre1For = (id: string): true | undefined =>
    element<NRCheckbox>(id).checked || undefined;
