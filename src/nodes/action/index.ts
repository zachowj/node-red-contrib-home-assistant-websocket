import Joi from 'joi';

import { createControllerDependencies } from '../../common/controllers/helpers';
import ClientEvents from '../../common/events/ClientEvents';
import InputService, { NodeInputs } from '../../common/services/InputService';
import upgradeNotices from '../../common/services/UpgradeNotices';
import Status from '../../common/status/Status';
import { TypedInputTypes } from '../../const';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getServerConfigNode } from '../../helpers/node';
import { getHomeAssistant } from '../../homeAssistant';
import { ClientEvent } from '../../homeAssistant/Websocket';
import {
    BaseNode,
    BaseNodeProperties,
    OutputProperty,
} from '../../types/nodes';
import ActionController from './ActionController';
import { Queue } from './const';
import type { FIXED_VALUE } from './shared';

export interface ActionFieldEntry {
    type: typeof FIXED_VALUE | TypedInputTypes;
    value: unknown;
}

export interface ActionNodeProperties extends BaseNodeProperties {
    action: string;
    actionFields: Record<string, ActionFieldEntry>;
    data: string;
    dataType: string;
    areaId?: string[];
    deviceId?: string[];
    entityId?: string[];
    floorId?: string[];
    labelId?: string[];
    mergeContext: string;
    mustacheAltTags: boolean;
    queue: Queue;
    outputProperties: OutputProperty[];
    blockInputOverrides: boolean;
}

export interface ActionNode extends BaseNode {
    config: ActionNodeProperties;
}

const inputs: NodeInputs = {
    action: {
        messageProp: 'payload.action',
        configProp: 'action',
    },
    target: {
        messageProp: 'payload.target',
    },
    data: {
        messageProp: 'payload.data',
        configProp: 'data',
        default: {},
    },

    // removed in 1.0, read so that the schema can reject them
    domain: {
        messageProp: 'payload.domain',
    },
    service: {
        messageProp: 'payload.service',
    },
};

// Ignoring these would call the configured action instead of the message's
const removedInput = Joi.forbidden().messages({
    'any.unknown': 'ha-action.error.domain_service_removed',
});

const removedInputs = Joi.object({
    payload: Joi.object().or('domain', 'service').unknown().required(),
}).unknown(true);

export const inputSchema: Joi.ObjectSchema = Joi.object({
    // first, as only the first error is reported
    domain: removedInput,
    service: removedInput,
    action: Joi.string().required(),
    data: Joi.alternatives(Joi.string().allow(''), Joi.object()).required(),
    target: Joi.object().keys({
        floor_id: Joi.alternatives(Joi.string(), Joi.array().optional()),
        area_id: Joi.alternatives(Joi.string(), Joi.array().optional()),
        device_id: Joi.alternatives(Joi.string(), Joi.array().optional()),
        entity_id: Joi.alternatives(Joi.string(), Joi.array().optional()),
        label_id: Joi.alternatives(Joi.string(), Joi.array().optional()),
    }),
}).unknown(true);

export default function actionNode(
    this: ActionNode,
    config: ActionNodeProperties,
): void {
    createNode(this, config);

    this.config = migrate(config);
    const serverConfigNode = getServerConfigNode(this.config.server);
    const homeAssistant = getHomeAssistant(serverConfigNode);

    const status = new Status({
        config: serverConfigNode.config,
        node: this,
    });
    const inputService = new InputService<ActionNodeProperties>({
        inputs,
        nodeConfig: this.config,
        schema: inputSchema,
    });
    if (this.config.blockInputOverrides) {
        inputService.disableInputOverrides();
    }
    const controllerDeps = createControllerDependencies(this, homeAssistant);

    const controller = new ActionController({
        inputService,
        node: this,
        status,
        ...controllerDeps,
    });

    // Listed, as the error is easy to miss
    if (!this.config.blockInputOverrides) {
        controller.addOptionalInput('removed-inputs', removedInputs, () => {
            upgradeNotices.recordInput(this, 'input-action-domain-service');
            // The input goes on, to be rejected
            return false;
        });
    }

    // Handle queue items when HA reconnected and in the running state
    if (this.config.queue !== Queue.None) {
        if (homeAssistant.isHomeAssistantRunning) {
            controller.onClientReady();
        }

        const clientEvents = new ClientEvents({
            node: this,
            emitter: homeAssistant.eventBus,
        });

        clientEvents.addListener(
            ClientEvent.Ready,
            controller.onClientReady.bind(controller),
        );
    }
}
