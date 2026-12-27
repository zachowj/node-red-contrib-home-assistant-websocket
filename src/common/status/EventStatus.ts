import { NodeStatus } from 'node-red';

import { ClientEvent, ClientState } from '../../homeAssistant/Websocket';
import { i18nKeyandParams } from '../../types/i18n';
import ClientEvents from '../events/ClientEvents';
import Status, {
    RegistrationStatus,
    StatusColor,
    StatusConstructor,
    StatusOptions,
    StatusShape,
} from './Status';

export interface EventsStatusConstructor extends StatusConstructor {
    clientEvents: ClientEvents;
    /** The connection's state when the node is created */
    connectionState?: ClientState;
}

/**
 * A status that also shows the connection to Home Assistant and the node's
 * standing problems. From most to least important: disabled, not connected,
 * config error, the node's own failed registration, its switch's failed
 * registration, and then connected, running, registered or what the node waits
 * for (`isIdle`).
 *
 * Other statuses from the node's work replace whatever is showing.
 */
export default class EventsStatus extends Status {
    #configError?: NodeStatus;
    #connectionState: ClientState;
    // What the node waits for. A change in the connection or a status from the
    // node's work ends it.
    #idle?: NodeStatus;
    #registrationError?: NodeStatus;
    #switchError?: NodeStatus;
    // The last status shown that a standing problem may replace
    #standing = this.lastStatus;

    /** Shows only the failed registrations of the node's switch */
    readonly switchRegistration: RegistrationStatus = {
        addNodeCloseListener: (callback) => this.addNodeCloseListener(callback),
        setRegistered: () => this.#clearSwitchError(),
        setRegistrationFailed: (text) => this.#setSwitchError(text),
    };

    constructor({
        clientEvents,
        connectionState = ClientState.Disconnected,
        ...props
    }: EventsStatusConstructor) {
        super(props);
        this.#connectionState = connectionState;

        clientEvents.addListeners(this, [
            [ClientEvent.Close, this.#onClientClose],
            [ClientEvent.Connecting, this.#onClientConnecting],
            [ClientEvent.Error, this.#onClientError],
            [ClientEvent.Open, this.#onClientOpen],
            [ClientEvent.Running, this.#onClientRunning],
        ]);
    }

    public set(status?: NodeStatus, options?: StatusOptions): void {
        if (options?.isIdle) {
            this.#idle = status;
            this.#showStanding();
        } else {
            this.#idle = undefined;
            super.set(status);
        }
    }

    /**
     * Shows an error in the node's config, for a node that runs despite it.
     * While the node is disabled or its enabled state is loading, it is kept
     * until the node is enabled.
     */
    public setConfigError(
        text: i18nKeyandParams = 'home-assistant.status.error',
    ): void {
        this.#configError = this.createErrorStatus(text);
        this.#showStanding();
    }

    /** The node's own registration, and not its switch's, was accepted */
    public setRegistered(): void {
        this.#registrationError = undefined;
        if (this.#problem) {
            this.#showStanding();
        } else {
            this.#show(
                this.createSuccessStatus('home-assistant.status.registered'),
            );
        }
    }

    /** The node's own registration, and not its switch's, failed */
    public setRegistrationFailed(text: i18nKeyandParams): void {
        this.#registrationError = this.createErrorStatus(text);
        this.#showStanding();
    }

    #setSwitchError(text: i18nKeyandParams): void {
        this.#switchError = this.createErrorStatus(text);
        if (this.#isShowingStanding) this.#showStanding();
    }

    #clearSwitchError(): void {
        const wasShowing = this.#isShowingSwitchError;
        this.#switchError = undefined;
        // Without a status yet, the node was deployed while connected
        if (wasShowing || this.#isShowingNothing) {
            this.#showStanding();
        }
    }

    // While the node is disabled, these are about the status kept for later
    get #isShowingStanding(): boolean {
        return this.lastStatus === this.#standing;
    }

    get #isShowingSwitchError(): boolean {
        return this.lastStatus === this.#switchError;
    }

    get #isShowingNothing(): boolean {
        return Object.keys(this.lastStatus).length === 0;
    }

    get #problem(): NodeStatus | undefined {
        return (
            this.#configError ?? this.#registrationError ?? this.#switchError
        );
    }

    #onClientError(): void {
        this.#setConnectionState(ClientState.Error);
    }

    #onClientClose(): void {
        this.#setConnectionState(ClientState.Disconnected);
    }

    #onClientConnecting(): void {
        this.#setConnectionState(ClientState.Connecting);
    }

    #onClientOpen(): void {
        this.#setConnectionState(ClientState.Connected);
    }

    #onClientRunning(): void {
        this.#setConnectionState(ClientState.Running);
    }

    #setConnectionState(state: ClientState): void {
        this.#connectionState = state;
        this.#idle = undefined;
        this.#showStanding();
    }

    #showStanding(): void {
        const isHealthy =
            this.#connectionState === ClientState.Connected ||
            this.#connectionState === ClientState.Running;
        this.#show(
            (isHealthy && (this.#problem ?? this.#idle)) ||
                this.getConnectionStatus(),
        );
    }

    // Unlike `set`, keeps the status for when a disabled node is enabled
    #show(status: NodeStatus): void {
        this.#standing = status;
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
