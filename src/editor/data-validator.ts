import { hasMustacheTags } from '@ha-websocket/editor-components/mustache-tags';
import { EditorRED } from 'node-red';

import { TypedInputTypes } from '../const';

declare const RED: EditorRED;

/**
 * The `validate` function for a `data` default whose type is stored in
 * `dataType`. It follows the contract of Node-RED's validators: `true` when
 * valid, otherwise the error if `opt` is passed and `false` if not.
 */
export function dataValidator() {
    return function (
        this: { dataType?: string },
        value: string,
        opt?: { label?: string },
    ): boolean {
        // the open dialog's type isn't on the node until Done is clicked
        const input = document.querySelector<HTMLInputElement>(
            '#node-input-dataType',
        );
        const type = input?.value || this.dataType;

        if (value === '') return true;
        // Either style of tag passes, whichever one the node renders
        if (type === TypedInputTypes.JSON && hasMustacheTags(value)) {
            return true;
        }

        // @ts-expect-error - DefinitelyTyped is missing this function
        const result = RED.utils.validateTypedProperty(value, type, opt);

        if (result === true) return true;
        // DefinitelyTyped types `validate` as returning only a boolean
        return (opt ? result : false) as boolean;
    };
}
