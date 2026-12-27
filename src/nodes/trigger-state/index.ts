import Joi from 'joi';

import { createControllerDependencies } from '../../common/controllers/helpers';
import ExposedNode from '../../common/exposedNode/ExposedNode';
import ComparatorService from '../../common/services/ComparatorService';
import InputService from '../../common/services/InputService';
import State from '../../common/State';
import TransformState, { TransformType } from '../../common/TransformState';
import outputInitially from '../../common/watchedEntities/outputInitially';
import type { WatchedEntitiesConfig } from '../../common/watchedEntities/types';
import {
    reportInvalidRegexes,
    requireWatchedEntities,
} from '../../common/watchedEntities/validation';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getServerConfigNode } from '../../helpers/node';
import { getHomeAssistant } from '../../homeAssistant';
import { BaseNode, BaseNodeProperties } from '../../types/nodes';
import { Constraint, CustomOutput, DISABLE, ENABLE } from './const';
import TriggerStateController from './TriggerStateController';

export interface TriggerStateProperties extends BaseNodeProperties {
    entities: WatchedEntitiesConfig;
    debugEnabled: boolean;
    constraints: Constraint[];
    customOutputs: CustomOutput[];
    outputInitially: boolean;
    stateType: TransformType;
    enableInput: boolean;
    exposeAsEntityConfig: string;
}

export interface TriggerStateNode extends BaseNode {
    config: TriggerStateProperties;
}

export const testingSchema = Joi.object({
    payload: Joi.object({
        entity_id: Joi.string().required(),
        old_state: Joi.object({
            state: Joi.string().required(),
        }).unknown(true),
        new_state: Joi.object({
            state: Joi.string().required(),
        }).unknown(true),
    }),
}).unknown(true);

export const enableSchema = Joi.object({
    payload: Joi.string().valid(ENABLE, DISABLE),
}).unknown(true);

export default function triggerState(
    this: TriggerStateNode,
    config: TriggerStateProperties,
) {
    createNode(this, config);

    this.config = migrate(config);

    const entities = requireWatchedEntities(
        this,
        this.config.entities,
        'trigger-state.error.entity_required',
    );

    const serverConfigNode = getServerConfigNode(this.config.server);
    const homeAssistant = getHomeAssistant(serverConfigNode);
    const exposedNode = new ExposedNode({
        node: this,
        homeAssistant,
        serverConfigNode,
        // The enable input works without a switch too
        createOwnState: () => new State(this),
        statusDifferences: { showsSwitchRegistration: true },
    });
    const controllerDeps = createControllerDependencies(this, homeAssistant);
    const transformState = new TransformState(
        serverConfigNode.config.ha_boolean,
    );
    const comparatorService = new ComparatorService({
        nodeRedContextService: controllerDeps.nodeRedContextService,
        homeAssistant,
        jsonataService: controllerDeps.jsonataService,
        transformState,
    });
    const inputService = new InputService<TriggerStateProperties>({
        nodeConfig: this.config,
    });
    const controller = new TriggerStateController({
        comparatorService,
        entities,
        exposedNode,
        inputService,
        node: this,
        transformState,
        ...controllerDeps,
    });

    // register custom inputs if inputs are enabled
    if (this.config.enableInput) {
        controller.addOptionalInput(
            'enable',
            enableSchema,
            controller.onInputEnabled.bind(controller),
        );
        controller.addOptionalInput(
            'testing',
            testingSchema,
            controller.onInputTesting.bind(controller),
        );
    }

    reportInvalidRegexes(this, entities, exposedNode.status);

    entities.watch(exposedNode.clientEvents, (evt) =>
        controller.onEntityStateChanged(evt),
    );

    if (this.config.outputInitially) {
        outputInitially({
            clientEvents: exposedNode.clientEvents,
            entities,
            handler: (evt) => controller.onEntityStateChanged(evt),
            homeAssistant,
            node: this,
            state: exposedNode.state,
            status: exposedNode.status,
        });
    }
}
