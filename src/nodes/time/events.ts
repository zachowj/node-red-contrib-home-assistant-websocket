import ClientEvents from '../../common/events/ClientEvents';
import { TypedInputTypes } from '../../const';
import { getEntitiesFromJsonata } from '../../helpers/utils';
import HomeAssistant from '../../homeAssistant/HomeAssistant';
import { ClientEvent } from '../../homeAssistant/Websocket';
import {
    DeepReadonly,
    HassStateChangedEvent,
} from '../../types/home-assistant';
import { TimeNode } from '.';
import TimeController from './TimeController';

export function startListener(
    clientEvents: ClientEvents,
    controller: TimeController,
    homeAssistant: HomeAssistant,
    node: TimeNode,
) {
    clientEvents.addListener(
        ClientEvent.Ready,
        controller.handleEvent.bind(controller),
    );

    clientEvents.addListener(
        `ha_events:state_changed:${node.config.entityId}`,
        ({ event }: DeepReadonly<HassStateChangedEvent>) => {
            if (event.new_state) controller.handleEvent();
            else controller.handleEntityRemoved();
        },
    );

    if (
        node.config.offsetType === TypedInputTypes.JSONata &&
        node.config.offset.length > 12
    ) {
        const ids = getEntitiesFromJsonata(node.config.offset);
        ids.forEach((id) => {
            // The node's own entity is listened to above
            clientEvents.addListener(
                `ha_events:state_changed:${id}`,
                ({ event }: DeepReadonly<HassStateChangedEvent>) => {
                    if (event.new_state) controller.handleEvent();
                },
            );
        });
    }

    // Named after this node, because every node on the server shares the event
    // bus: a state_changed topic would reach the others with no event
    if (homeAssistant.isHomeAssistantRunning) {
        const startEvent = `time:start:${node.id}`;
        clientEvents.addListener(
            startEvent,
            controller.handleEvent.bind(controller),
        );
        clientEvents.emit(startEvent);
    }
}
