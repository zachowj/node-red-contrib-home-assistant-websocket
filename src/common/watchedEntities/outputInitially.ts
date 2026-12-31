import { HaEvent } from '../../homeAssistant';
import HomeAssistant from '../../homeAssistant/HomeAssistant';
import { ClientEvent } from '../../homeAssistant/Websocket';
import {
    DeepReadonly,
    HassEntity,
    HassStateChangedEvent,
} from '../../types/home-assistant';
import { BaseNode } from '../../types/nodes';
import { getErrorData } from '../errors/inputErrorHandler';
import ClientEvents from '../events/ClientEvents';
import { NodeEvent } from '../events/Events';
import State from '../State';
import Status from '../status/Status';
import WatchedEntities from './WatchedEntities';

interface OutputInitiallyOptions {
    // Stops sending the remaining states once the node is disabled, even if
    // it's enabled again
    addDisabledListener?: (listener: () => void) => void;
    clientEvents: ClientEvents;
    entities: WatchedEntities;
    handler: (evt: DeepReadonly<HassStateChangedEvent>) => Promise<void>;
    homeAssistant: HomeAssistant;
    node: BaseNode;
    // Holds whether the node is enabled: its own or the exposed entity's.
    // Without one, the node is always enabled
    state?: State;
    status: Status;
}

const createEvent = (
    entity: DeepReadonly<HassEntity>,
): DeepReadonly<HassStateChangedEvent> =>
    ({
        event_type: HaEvent.StateChanged,
        entity_id: entity.entity_id,
        event: {
            entity_id: entity.entity_id,
            old_state: entity,
            new_state: entity,
        },
    }) as DeepReadonly<HassStateChangedEvent>;

// Passes the current state of each watched entity to the handler, once Home
// Assistant is running
export default function outputInitially({
    addDisabledListener,
    clientEvents,
    entities,
    handler,
    homeAssistant,
    node,
    state,
    status,
}: OutputInitiallyOptions): void {
    // An exposed entity's state can stay open when only this node closes
    let closed = false;
    node.on(NodeEvent.Close, () => {
        closed = true;
    });

    const run = async () => {
        try {
            await state?.ready;
        } catch {
            // The state reports the error itself
            return;
        }
        if (closed || state?.isClosed() || state?.isEnabled() === false) return;

        let disabled = false;
        addDisabledListener?.(() => {
            disabled = true;
        });

        for (const entity of entities.currentStates(homeAssistant)) {
            try {
                await handler(createEvent(entity));
            } catch (e) {
                const { error, statusMessage } = getErrorData(e);
                status.setError(statusMessage);
                node.error(error);
            }
            if (closed || disabled) return;
        }
    };

    // Already running when the node is deployed without its server config
    if (homeAssistant.isHomeAssistantRunning) {
        run();
    } else {
        clientEvents.addListener(ClientEvent.InitialConnectionReady, run);
    }
}
