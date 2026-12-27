import { createControllerDependencies } from '../../common/controllers/helpers';
import ExposedNode from '../../common/exposedNode/ExposedNode';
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
import { CalendarEventType } from './const';
import { startListeners } from './events';
import EventsCalendarController from './EventsCalendarController';

export interface EventsCalendarNodeProperties extends BaseNodeProperties {
    exposeAsEntityConfig: string;
    entityId: string;
    filter?: string;
    filterType: TypedInputTypes;
    eventType: CalendarEventType;
    offset: string;
    offsetType: TypedInputTypes;
    offsetUnits: string;
    outputProperties: OutputProperty[];
}

export interface EventsCalendarNode extends BaseNode {
    config: EventsCalendarNodeProperties;
}

export default function eventsCalendarNode(
    this: EventsCalendarNode,
    config: EventsCalendarNodeProperties,
) {
    createNode(this, config);

    this.config = migrate(config);

    const serverConfigNode = getServerConfigNode(this.config.server);
    const homeAssistant = getHomeAssistant(serverConfigNode);
    const exposedNode = new ExposedNode({
        node: this,
        homeAssistant,
        serverConfigNode,
    });
    const controllerDeps = createControllerDependencies(this, homeAssistant);

    const controller = new EventsCalendarController({
        exposedNode,
        node: this,
        ...controllerDeps,
    });

    startListeners(
        exposedNode.clientEvents,
        controller,
        homeAssistant,
        this,
        exposedNode.status,
    );
}
