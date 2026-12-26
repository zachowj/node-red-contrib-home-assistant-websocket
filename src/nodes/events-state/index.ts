import type { ConditionGroup } from '../../common/conditions/types';
import { createControllerDependencies } from '../../common/controllers/helpers';
import ClientEvents from '../../common/events/ClientEvents';
import EventsStatus from '../../common/status/EventStatus';
import outputInitially from '../../common/watchedEntities/outputInitially';
import type { WatchedEntitiesConfig } from '../../common/watchedEntities/types';
import {
    reportInvalidRegexes,
    requireWatchedEntities,
} from '../../common/watchedEntities/validation';
import { TypedInputTypes } from '../../const';
import createNode from '../../helpers/createNode';
import { migrate } from '../../helpers/migrate';
import { getExposeAsConfigNode, getServerConfigNode } from '../../helpers/node';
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
        'server-state-changed.error.entity_required',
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

    const status = new EventsStatus({
        clientEvents,
        config: serverConfigNode.config,
        exposeAsEntityConfigNode: exposeAsConfigNode,
        node: this,
    });
    clientEvents.setStatus(status);
    const controllerDeps = createControllerDependencies(this, homeAssistant);
    const controller = new EventsStateController({
        haBooleans: serverConfigNode.config.ha_boolean,
        node: this,
        status,
        ...controllerDeps,
    });
    controller.setExposeAsConfigNode(exposeAsConfigNode);

    reportInvalidRegexes(this, entities, status);

    entities.watch(clientEvents, (evt) =>
        controller.onHaEventsStateChanged(evt),
    );

    if (this.config.outputInitially) {
        outputInitially({
            clientEvents,
            entities,
            handler: (evt) => controller.onHaEventsStateChanged(evt, true),
            homeAssistant,
            node: this,
            state: exposeAsConfigNode?.state,
            status,
        });
    }
}
