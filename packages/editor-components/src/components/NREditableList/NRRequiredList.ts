import { PropertyValues } from 'lit';

import { t } from '../../utils/translate.js';
import { NREditableList } from './NREditableList.js';

/**
 * The base of the lists whose items are strings. With `required`, it shows the
 * error while no item is non-blank; it then owns `error`.
 */
export class NRRequiredList extends NREditableList<string> {
    protected override willUpdate(changed: PropertyValues) {
        super.willUpdate(changed);
        if (!this.required) return;
        const filled =
            Array.isArray(this.value) &&
            this.value.some((item) => String(item ?? '').trim());
        this.error = filled ? '' : t('common.required');
    }
}
