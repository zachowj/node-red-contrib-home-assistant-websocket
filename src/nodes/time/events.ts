import ClientEvents from '../../common/events/ClientEvents';
import { TypedInputTypes } from '../../const';
import { getEntitiesFromJsonata } from '../../helpers/utils';
import HomeAssistant from '../../homeAssistant/HomeAssistant';
import { ClientEvent } from '../../homeAssistant/Websocket';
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
        controller.handleEvent.bind(controller),
    );

    if (
        node.config.offsetType === TypedInputTypes.JSONata &&
        node.config.offset.length > 12
    ) {
        const ids = getEntitiesFromJsonata(node.config.offset);
        ids.forEach((id) => {
            clientEvents.addListener(
                `ha_events:state_changed:${id}`,
                controller.handleEvent.bind(controller),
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
