import { getErrorData } from '../../common/errors/inputErrorHandler';
import ClientEvents from '../../common/events/ClientEvents';
import Status from '../../common/status/Status';
import { HA_EVENTS, TypedInputTypes } from '../../const';
import { getEntitiesFromJsonata } from '../../helpers/utils';
import { HaEvent } from '../../homeAssistant';
import HomeAssistant from '../../homeAssistant/HomeAssistant';
import { ClientEvent } from '../../homeAssistant/Websocket';
import {
    DeepReadonly,
    HassStateChangedEvent,
} from '../../types/home-assistant';
import { PollStateNode, PollStateNodeProperties } from '.';
import PollStateController from './PollStateController';

export async function startListeners({
    config,
    clientEvents,
    controller,
    homeAssistant,
    node,
    status,
}: {
    config: PollStateNodeProperties;
    clientEvents: ClientEvents;
    controller: PollStateController;
    homeAssistant: HomeAssistant;
    node: PollStateNode;
    status: Status;
}) {
    // A removed entity is no change to act on
    const unlessRemoved =
        (handler: () => Promise<void>) =>
        async ({ event }: DeepReadonly<HassStateChangedEvent>) => {
            if (event.new_state) await handler();
        };

    if (config.outputOnChanged) {
        clientEvents.addListener(
            `${HA_EVENTS}:${HaEvent.StateChanged}:${config.entityId}`,
            unlessRemoved(controller.onTimer.bind(controller)),
        );
    }

    if (config.outputInitially) {
        if (homeAssistant.isHomeAssistantRunning) {
            await controller.onTimer().catch((e) => {
                const { error, statusMessage } = getErrorData(e);
                status.setError(statusMessage);
                node.error(error);
            });
        } else {
            clientEvents.addListener(
                ClientEvent.InitialConnectionReady,
                controller.onTimer.bind(controller),
            );
        }
    }

    if (homeAssistant.isHomeAssistantRunning) {
        await controller.onIntervalUpdate().catch((e) => {
            const { error, statusMessage } = getErrorData(e);
            status.setError(statusMessage);
            node.error(error);
        });
    } else {
        clientEvents.addListener(
            ClientEvent.Ready,
            controller.onIntervalUpdate.bind(controller),
        );
    }

    if (
        config.updateIntervalType === TypedInputTypes.JSONata &&
        config.updateInterval.length > 12
    ) {
        const ids = getEntitiesFromJsonata(config.updateInterval);
        ids.forEach((id) => {
            clientEvents.addListener(
                `${HA_EVENTS}:${HaEvent.StateChanged}:${id}`,
                unlessRemoved(controller.onIntervalUpdate.bind(controller)),
            );
        });
    }
}
