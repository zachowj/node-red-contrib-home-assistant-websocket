import { EventEmitter } from 'events';

import { getExposeAsConfigNode } from '../../helpers/node';
import { Credentials, HaEvent } from '../../homeAssistant';
import HomeAssistant from '../../homeAssistant/HomeAssistant';
import { EntityConfigNode } from '../../nodes/entity-config';
import { BaseNode, NodeMessage, ServerNode } from '../../types/nodes';
import { getErrorData } from '../errors/inputErrorHandler';
import ClientEvents from '../events/ClientEvents';
import Events from '../events/Events';
import { TriggerPayload } from '../integration/BidirectionalEntityIntegration';
import State from '../State';
import EventsStatus from '../status/EventStatus';

/**
 * Temporary: how a kind of node's status differs from the others'. Showing a
 * failed switch registration the same way on every exposed node ("Show a failed
 * switch registration on every exposed node", ticket 02) removes it.
 */
export interface StatusDifferences {
    /** The status shows nothing about the connection to Home Assistant */
    hidesConnection?: boolean;
    /** Errors in `clientEvents` listeners are only logged */
    hidesListenerErrors?: boolean;
    /** The switch's registration, successful or failed, shows on the status */
    showsSwitchRegistration?: boolean;
}

export interface ExposedNodeOptions {
    node: BaseNode & { config: { exposeAsEntityConfig: string } };
    homeAssistant: HomeAssistant;
    serverConfigNode: ServerNode<Credentials>;
    /**
     * Creates the state that enables and disables the node while it isn't
     * exposed. Without one, a node that isn't exposed is always enabled.
     */
    createOwnState?: () => State;
    statusDifferences?: StatusDifferences;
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
        statusDifferences: {
            hidesConnection = false,
            hidesListenerErrors = false,
            showsSwitchRegistration = false,
        } = {},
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
            clientEvents: hidesConnection
                ? new ClientEvents({ node, emitter: new EventEmitter() })
                : this.clientEvents,
            config: serverConfigNode.config,
            enabledState: this,
            node,
        });
        if (!hidesListenerErrors) this.clientEvents.setStatus(this.status);

        if (this.state) {
            // A state's changes are emitted on the node it belongs to
            const stateEvents = new Events({
                node,
                emitter: this.#entityConfigNode ?? node,
            });
            stateEvents.addListener(HaEvent.StateChanged, () =>
                this.status.refresh(),
            );
            if (this.#entityConfigNode) {
                stateEvents.addListener(
                    HaEvent.AutomationTriggered,
                    this.#onTriggered.bind(this),
                );
            }
        }

        if (showsSwitchRegistration) {
            this.#entityConfigNode?.integration.setStatus(this.status);
        }
    }

    get isEnabled(): boolean {
        return this.state?.isEnabled() ?? true;
    }

    /** Enables or disables the node, and updates its switch if it's exposed */
    setEnabled(enable: boolean): void {
        this.#entityConfigNode?.integration
            .updateStateAndAttributes(enable, {})
            .catch((err) => {
                this.#node.error(
                    `Error updating entity. Error Message: ${getErrorData(err).error.message}`,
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
