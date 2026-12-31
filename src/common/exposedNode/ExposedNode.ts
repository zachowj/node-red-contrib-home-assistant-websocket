import { RED } from '../../globals';
import { getExposeAsConfigNode } from '../../helpers/node';
import { Credentials, HaEvent } from '../../homeAssistant';
import HomeAssistant from '../../homeAssistant/HomeAssistant';
import { ClientState } from '../../homeAssistant/Websocket';
import { EntityConfigNode } from '../../nodes/entity-config';
import { BaseNode, NodeMessage, ServerNode } from '../../types/nodes';
import { getErrorData } from '../errors/inputErrorHandler';
import ClientEvents from '../events/ClientEvents';
import Events from '../events/Events';
import { TriggerPayload } from '../integration/BidirectionalEntityIntegration';
import State from '../State';
import EventsStatus from '../status/EventStatus';

export interface ExposedNodeOptions {
    node: BaseNode & { config: { exposeAsEntityConfig: string } };
    homeAssistant: HomeAssistant;
    serverConfigNode: ServerNode<Credentials>;
    /**
     * Creates the state that enables and disables the node while it isn't
     * exposed. Without one, a node that isn't exposed is always enabled.
     */
    createOwnState?: () => State;
}

/**
 * A node that can have its own switch entity in Home Assistant. The switch
 * enables and disables the node, and Home Assistant can trigger the node. A
 * node without the setting, or whose entity config is missing, isn't exposed.
 *
 * Controllers check `isEnabled` in their own handlers.
 */
export default class ExposedNode {
    readonly #entityConfigNode?: EntityConfigNode;
    readonly #node: BaseNode;
    readonly #disabledListeners: (() => void)[] = [];

    /** Listens to Home Assistant */
    readonly clientEvents: ClientEvents;
    /** Holds whether the node is enabled. Without one, it always is */
    readonly state?: State;
    readonly status: EventsStatus;

    constructor({
        node,
        homeAssistant,
        serverConfigNode,
        createOwnState,
    }: ExposedNodeOptions) {
        this.#node = node;
        this.#entityConfigNode = getExposeAsConfigNode(
            node.config.exposeAsEntityConfig,
        );
        this.state = this.#entityConfigNode
            ? this.#entityConfigNode.state
            : createOwnState?.();

        this.clientEvents = new ClientEvents({
            node,
            emitter: homeAssistant.eventBus,
        });
        this.status = new EventsStatus({
            clientEvents: this.clientEvents,
            config: serverConfigNode.config,
            connectionState: homeAssistant.isHomeAssistantRunning
                ? ClientState.Running
                : homeAssistant.connectionState,
            enabledState: this,
            node,
        });
        this.clientEvents.setStatus(this.status);

        if (this.state) {
            // A state's changes are emitted on the node it belongs to
            const stateEvents = new Events({
                node,
                emitter: this.#entityConfigNode ?? node,
            });
            stateEvents.setStatus(this.status);
            stateEvents.addListener(HaEvent.StateChanged, () => {
                if (!this.isEnabled) {
                    this.#disabledListeners.forEach((listener) => listener());
                }
                this.status.refresh();
            });
            if (this.#entityConfigNode) {
                stateEvents.addListener(
                    HaEvent.AutomationTriggered,
                    this.#onTriggered.bind(this),
                );
            }
        }

        this.#entityConfigNode?.integration.setStatus(
            this.status.switchRegistration,
        );
    }

    get isEnabled(): boolean {
        return this.state?.isEnabled() ?? true;
    }

    /** Calls `listener` when the node is disabled, maybe more than once */
    addDisabledListener(listener: () => void): void {
        this.#disabledListeners.push(listener);
    }

    /** Enables or disables the node, and updates its switch if it's exposed */
    setEnabled(enable: boolean): void {
        this.#entityConfigNode?.integration
            .updateStateAndAttributes(enable, {})
            .catch((err) => {
                this.#node.error(
                    RED._('home-assistant.error.updating_entity', {
                        error: getErrorData(err).error.message,
                    }),
                );
            });
        this.state?.setEnabled(enable);
    }

    #onTriggered(data: TriggerPayload) {
        if (!this.isEnabled) return;

        const outputCount = this.#node.wires.length;

        // If there are no outputs, there is nothing to do
        if (outputCount === 0) return;

        // Remove any paths that are greater than the number of outputs
        const paths = data.output_path
            .split(',')
            .map((path) => Number(path))
            .filter((path) => path <= outputCount);

        // If there are no paths, there is nothing to do
        if (paths.length === 0) return;

        let payload: NodeMessage | (NodeMessage | null)[];

        // If there is only one path and it is 0 or 1, return the payload as is
        if (paths.length === 1 && paths.includes(1)) {
            payload = data.message;
        } else if (paths.includes(0)) {
            // create an array the size of the number of outputs and fill it with the payload
            payload = new Array(outputCount).fill([data.message]);
        } else {
            // create an array and fill it with the message only if index exists in paths
            payload = new Array(outputCount)
                .fill(0)
                .map((_, index) =>
                    paths.includes(index + 1) ? data.message : null,
                );
        }

        this.status.setSuccess('home-assistant.status.triggered');
        this.#node.send(payload);
    }
}
