import type { ConditionGroup } from '../../common/conditions/types';
import { createControllerDependencies } from '../../common/controllers/helpers';
import ExposedNode from '../../common/exposedNode/ExposedNode';
import outputInitially from '../../common/watchedEntities/outputInitially';
import type { WatchedEntitiesConfig } from '../../common/watchedEntities/types';
import {
    reportInvalidRegexes,
    requireWatchedEntities,
} from '../../common/watchedEntities/validation';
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
import EventsStateController from './EventsStateController';

export interface EventsStateNodeProperties extends BaseNodeProperties {
    exposeAsEntityConfig: string;
    outputInitially: boolean;
    entities: WatchedEntitiesConfig;
    conditions: ConditionGroup;
    outputOnlyOnStateChange: boolean;
    for: string;
    forType: TypedInputTypes;
    forUnits: string;
    // Runs For as 0.89.x did. Only upgraded nodes have it
    // TODO: Remove in version 2.0
    pre1For?: boolean;
    ignorePrevStateNull: boolean;
    ignorePrevStateUnknown: boolean;
    ignorePrevStateUnavailable: boolean;
    ignoreCurrentStateUnknown: boolean;
    ignoreCurrentStateUnavailable: boolean;
    outputProperties: OutputProperty[];
}

export interface EventsStateNode extends BaseNode {
    config: EventsStateNodeProperties;
}

export default function eventsStateNode(
    this: EventsStateNode,
    config: EventsStateNodeProperties,
) {
    createNode(this, config);

    this.config = migrate(config);

    const entities = requireWatchedEntities(
        this,
        this.config.entities,
        'home-assistant.error.entity_required',
    );

    const serverConfigNode = getServerConfigNode(this.config.server);
    const homeAssistant = getHomeAssistant(serverConfigNode);
    const exposedNode = new ExposedNode({
        node: this,
        homeAssistant,
        serverConfigNode,
    });
    const controllerDeps = createControllerDependencies(this, homeAssistant);
    const controller = new EventsStateController({
        haBooleans: serverConfigNode.config.ha_boolean,
        exposedNode,
        node: this,
        ...controllerDeps,
    });

    reportInvalidRegexes(this, entities, exposedNode.status);

    entities.watch(exposedNode.clientEvents, (evt) =>
        controller.onHaEventsStateChanged(evt),
    );

    if (this.config.outputInitially) {
        outputInitially({
            addDisabledListener: (listener) =>
                exposedNode.addDisabledListener(listener),
            clientEvents: exposedNode.clientEvents,
            entities,
            handler: (evt) => controller.onHaEventsStateChanged(evt, true),
            homeAssistant,
            node: this,
            state: exposedNode.state,
            status: exposedNode.status,
        });
    }
}
