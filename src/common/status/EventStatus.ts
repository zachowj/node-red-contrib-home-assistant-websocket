import { NodeStatus } from 'node-red';

import { ClientEvent, ClientState } from '../../homeAssistant/Websocket';
import { i18nKeyandParams } from '../../types/i18n';
import ClientEvents from '../events/ClientEvents';
import Status, { StatusColor, StatusConstructor, StatusShape } from './Status';

export interface EventsStatusConstructor extends StatusConstructor {
    clientEvents: ClientEvents;
}

export default class EventsStatus extends Status {
    #configError?: NodeStatus;
    #connectionState = ClientState.Disconnected;

    constructor(props: EventsStatusConstructor) {
        super(props);

        props.clientEvents.addListeners(this, [
            [ClientEvent.Close, this.#onClientClose],
            [ClientEvent.Connecting, this.#onClientConnecting],
            [ClientEvent.Error, this.#onClientError],
            [ClientEvent.Open, this.#onClientOpen],
            [ClientEvent.Running, this.#onClientRunning],
        ]);
    }

    /**
     * Shows an error in the node's config, for a node that runs despite it. It
     * replaces the statuses that say all is well: connected, running and
     * registered. While the node is disabled or its enabled state is loading,
     * it is kept until the node is enabled.
     */
    public setConfigError(
        text: i18nKeyandParams = 'home-assistant.status.error',
    ): void {
        this.#configError = {
            fill: StatusColor.Red,
            shape: StatusShape.Ring,
            text: this.translateText(text),
        };
        this.#show(this.#configError);
    }

    public setRegistered(): void {
        if (this.#configError) {
            this.set(this.#configError);
        } else {
            super.setRegistered();
        }
    }

    #onClientError(): void {
        this.#connectionState = ClientState.Error;
        this.#updateConnectionStatus();
    }

    #onClientClose(): void {
        this.#connectionState = ClientState.Disconnected;
        this.#updateConnectionStatus();
    }

    #onClientConnecting(): void {
        this.#connectionState = ClientState.Connecting;
        this.#updateConnectionStatus();
    }

    #onClientOpen(): void {
        this.#connectionState = ClientState.Connected;
        this.#updateConnectionStatus();
    }

    #onClientRunning(): void {
        this.#connectionState = ClientState.Running;
        this.#updateConnectionStatus();
    }

    #updateConnectionStatus(): void {
        const isHealthy =
            this.#connectionState === ClientState.Connected ||
            this.#connectionState === ClientState.Running;
        this.#show(
            (isHealthy && this.#configError) || this.getConnectionStatus(),
        );
    }

    // Unlike `set`, keeps the status for when a disabled node is enabled
    #show(status: NodeStatus): void {
        this.lastStatus = status;
        this.updateStatus(status);
    }

    protected getConnectionStatus(): NodeStatus {
        const status: NodeStatus = {
            fill: StatusColor.Red,
            shape: StatusShape.Ring,
            text: 'home-assistant.status.disconnected',
        };

        switch (this.#connectionState) {
            case ClientState.Connected:
                status.fill = StatusColor.Green;
                status.text = 'home-assistant.status.connected';
                break;
            case ClientState.Connecting:
                status.fill = StatusColor.Yellow;
                status.text = 'home-assistant.status.connecting';
                break;
            case ClientState.Error:
                status.text = 'home-assistant.status.error';
                break;
            case ClientState.Running:
                status.fill = StatusColor.Green;
                status.text = 'home-assistant.status.running';
                break;
        }

        return status;
    }
}
