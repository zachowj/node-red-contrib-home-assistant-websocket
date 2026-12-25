import Joi from 'joi';

import type { ConditionGroup } from '../../common/conditions/types';
import { createControllerDependencies } from '../../common/controllers/helpers';
import InputService, { NodeInputs } from '../../common/services/InputService';
import Status from '../../common/status/Status';
import { TypedInputTypes } from '../../const';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getServerConfigNode } from '../../helpers/node';
import { getHomeAssistant } from '../../homeAssistant';
import {
    BaseNode,
    BaseNodeProperties,
    OutputProperty,
} from '../../types/nodes';
import CurrentStateController from './CurrentStateController';

export interface CurrentStateNodeProperties extends BaseNodeProperties {
    conditions: ConditionGroup;
    entity_id: string;
    blockInputOverrides: boolean;
    outputProperties: OutputProperty[];
    for: string;
    forType: TypedInputTypes;
    forUnits: string;
}

export interface CurrentStateNode extends BaseNode {
    config: CurrentStateNodeProperties;
}

export const inputs: NodeInputs = {
    entityId: {
        messageProp: ['payload.entity_id', 'payload.entityId'],
        configProp: 'entity_id',
    },
};

export const inputSchema: Joi.ObjectSchema = Joi.object({
    entityId: Joi.string().required(),
});

export default function currentStateNode(
    this: CurrentStateNode,
    config: CurrentStateNodeProperties,
): void {
    createNode(this, config);

    this.config = migrate(config);
    const serverConfigNode = getServerConfigNode(this.config.server);
    const homeAssistant = getHomeAssistant(serverConfigNode);

    const status = new Status({
        config: serverConfigNode.config,
        node: this,
    });
    const inputService = new InputService<CurrentStateNodeProperties>({
        inputs,
        nodeConfig: this.config,
        schema: inputSchema,
    });
    if (this.config.blockInputOverrides) {
        inputService.disableInputOverrides();
    }
    const controllerDeps = createControllerDependencies(this, homeAssistant);
    // eslint-disable-next-line no-new
    new CurrentStateController({
        haBooleans: serverConfigNode.config.ha_boolean,
        inputService,
        node: this,
        status,
        ...controllerDeps,
    });
}
