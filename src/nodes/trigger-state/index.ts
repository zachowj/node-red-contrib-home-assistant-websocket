import Joi from 'joi';

import { createControllerDependencies } from '../../common/controllers/helpers';
import ClientEvents from '../../common/events/ClientEvents';
import Events from '../../common/events/Events';
import ComparatorService from '../../common/services/ComparatorService';
import InputService from '../../common/services/InputService';
import State from '../../common/State';
import EventsStatus from '../../common/status/EventStatus';
import TransformState, { TransformType } from '../../common/TransformState';
import outputInitially from '../../common/watchedEntities/outputInitially';
import type { WatchedEntitiesConfig } from '../../common/watchedEntities/types';
import {
    reportInvalidRegexes,
    requireWatchedEntities,
} from '../../common/watchedEntities/validation';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getExposeAsConfigNode, getServerConfigNode } from '../../helpers/node';
import { getHomeAssistant } from '../../homeAssistant';
import { BaseNode, BaseNodeProperties } from '../../types/nodes';
import { Constraint, CustomOutput, DISABLE, ENABLE } from './const';
import TriggerStateController from './TriggerStateController';
import TriggerStateStatus from './TriggerStateStatus';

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
    const exposeAsConfigNode = getExposeAsConfigNode(
        this.config.exposeAsEntityConfig,
    );

    const clientEvents = new ClientEvents({
        node: this,
        emitter: homeAssistant.eventBus,
    });
    let status: EventsStatus;
    let state: State | undefined;

    if (exposeAsConfigNode) {
        status = new EventsStatus({
            clientEvents,
            config: serverConfigNode.config,
            exposeAsEntityConfigNode: exposeAsConfigNode,
            node: this,
        });
    } else {
        // create a state to track the enabled state of the node
        // only needed if the node is not exposed to HA
        const events = new Events({
            node: this,
            emitter: this,
        });
        state = new State(this);
        status = new TriggerStateStatus({
            clientEvents,
            config: serverConfigNode.config,
            events,
            exposeAsEntityConfigNode: exposeAsConfigNode,
            node: this,
            state,
        });
    }
    clientEvents.setStatus(status);
    exposeAsConfigNode?.integration.setStatus(status);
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
        inputService,
        node: this,
        state,
        status,
        transformState,
        ...controllerDeps,
    });
    controller.setExposeAsConfigNode(exposeAsConfigNode);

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

    reportInvalidRegexes(this, entities, status);

    entities.watch(clientEvents, (evt) => controller.onEntityStateChanged(evt));

    if (this.config.outputInitially) {
        outputInitially({
            clientEvents,
            entities,
            handler: (evt) => controller.onEntityStateChanged(evt),
            homeAssistant,
            node: this,
            state: state ?? exposeAsConfigNode?.state,
            status,
        });
    }
}
