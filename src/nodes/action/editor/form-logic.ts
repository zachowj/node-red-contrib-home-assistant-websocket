import type { ActionFormLogic } from '@ha-websocket/editor-components/components/HaActionForm/HaActionForm';

import { getJsonata } from '../../../editor/node-red/jsonata';
import { findService, parseActionName } from '../shared';
import { buildFieldSchema } from './field-schema';
import {
    type ActionFormInputs,
    actionFormState,
    convertFormData,
} from './form-state';
import { hasExistingValues, parseActionCall } from './import-action';
import { pickAction } from './pick-action';
import { createLabelLoader, loadActionDescription } from './translations';

/** What the component gives, and Node-RED's parser. */
const inputsFor = (
    inputs: Parameters<ActionFormLogic['view']>[0],
): ActionFormInputs => ({
    ...inputs,
    jsonata: getJsonata(),
});

/** The action node's rules, for `<ha-ws-action-form>`. */
export const actionFormLogic: ActionFormLogic = {
    view: (inputs) => actionFormState(inputsFor(inputs)),
    pick: pickAction,
    convert: (inputs) => convertFormData(inputsFor(inputs)),
    parse: (text, services, options) =>
        parseActionCall(
            text,
            (name) => buildFieldSchema(findService(name, services)),
            options,
        ),
    replaces: hasExistingValues,
    parseName: parseActionName,
    createLabelLoader,
    description: loadActionDescription,
};
