import type { ActionFormRegistries } from '@ha-websocket/editor-components/components/HaActionForm/HaActionForm';
import type {
    FieldSection,
    FieldValue,
} from '@ha-websocket/editor-components/field-schema';
import type {
    HaDataMap,
    HaService,
} from '@ha-websocket/editor-components/ha-data-source';

import { type ActionTargets, findService, parseActionName } from '../shared';
import {
    convertData,
    type ConvertResult,
    type ConvertStop,
} from './convert-data';
import { dataKeys, type Jsonata } from './data-keys';
import { allTargetsFixed, expandTargets } from './expand-targets';
import { buildFieldSchema, withQuirks } from './field-schema';
import { allowedTargetIds } from './target-filter';
import { actionTargetFilters, takesTargets } from './targets';

/** What the node holds, and what is known about its server. */
export interface ActionFormInputs {
    action: string;
    targets: ActionTargets;
    /**
     * Whether the target row stays when the action takes no targets: there were
     * some at the last action or server change, or at a services push since.
     */
    keepTargetRow: boolean;
    fields: FieldValue;
    data: string;
    dataType: string;
    /** The node renders its data with `<%` and `%>`. */
    altTags: boolean;
    services: HaDataMap['services'];
    registries: ActionFormRegistries;
    /** Node-RED's own parser. */
    jsonata: Jsonata;
}

/** What the action form shows. */
export interface ActionFormView {
    /** The action's fields; empty when it has none or isn't known. */
    schema: FieldSection[];
    /** The server's description of the action; `undefined` when not known. */
    service: HaService | undefined;
    targetRowShown: boolean;
    /** The targets to offer; `undefined` offers them all. */
    allowedIds: ReturnType<typeof allowedTargetIds>;
    /** The entities the fixed targets stand for. */
    entityIds: string[];
    /** Whether `entityIds` is all the action acts on, to filter fields by. */
    targetsFixed: boolean;
    /** The keys that Data sets. */
    dataKeys: string[];
    convert: {
        shown: boolean;
        enabled: boolean;
        /** Why Data can't be converted. */
        reason?: ConvertStop;
    };
}

type ConvertInputs = Pick<
    ActionFormInputs,
    | 'action'
    | 'fields'
    | 'data'
    | 'dataType'
    | 'altTags'
    | 'services'
    | 'jsonata'
>;

function fieldSchema(
    action: string,
    services: HaDataMap['services'],
): FieldSection[] {
    const { domain, service } = parseActionName(action);
    return withQuirks(
        buildFieldSchema(findService(action, services)) ?? [],
        `${domain}.${service}`,
    );
}

/** The fields and Data to hold once Data is converted to fields. */
export function convertFormData({
    action,
    fields,
    data,
    dataType,
    altTags,
    services,
    jsonata,
}: ConvertInputs): ConvertResult {
    const { domain, service } = parseActionName(action);
    return convertData(data, {
        schema: fieldSchema(action, services),
        fields,
        action: `${domain}.${service}`,
        altTags,
        jsonata: dataType === 'jsonata' ? jsonata : undefined,
    });
}

function convertRow(inputs: ConvertInputs): ActionFormView['convert'] {
    if (!inputs.data.trim()) return { shown: false, enabled: false };
    const result = convertFormData(inputs);
    return {
        shown: true,
        enabled: result.ok,
        reason: result.ok ? undefined : result.reason,
    };
}

/**
 * Everything the action form shows, worked out from what the node holds and
 * its server's data. The same inputs always give the same view.
 */
export function actionFormState(inputs: ActionFormInputs): ActionFormView {
    const { action, targets, services, registries } = inputs;
    const takes = takesTargets(action, services);
    const entityIds = expandTargets(targets, registries);
    // a group target can't be expanded before the registries arrive
    const grouped = Object.entries(targets).some(
        ([type, ids]) => type !== 'entity' && ids.length > 0,
    );
    const loaded = !grouped || registries.entityRegistry.length > 0;

    return {
        schema: fieldSchema(action, services),
        service: findService(action, services),
        // leftover targets stay in view, to be seen and removed
        targetRowShown: takes || inputs.keepTargetRow,
        allowedIds: allowedTargetIds(
            actionTargetFilters(action, services),
            registries,
        ),
        entityIds: entityIds ?? [],
        targetsFixed:
            entityIds !== undefined &&
            allTargetsFixed(targets) &&
            loaded &&
            takes,
        dataKeys: dataKeys(inputs.data, inputs.dataType, inputs.jsonata),
        convert: convertRow(inputs),
    };
}
