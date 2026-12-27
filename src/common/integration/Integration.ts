import HomeAssistant from '../../homeAssistant/HomeAssistant';
import { ClientEvent } from '../../homeAssistant/Websocket';
import { SubscriptionUnsubscribe } from '../../types/home-assistant';
import { BaseNode } from '../../types/nodes';
import HomeAssistantError, {
    isHomeAssistantApiError,
} from '../errors/HomeAssistantError';
import { getErrorData } from '../errors/inputErrorHandler';
import ClientEvents from '../events/ClientEvents';
import State from '../State';
import { RegistrationStatus } from '../status/Status';

export enum IntegrationState {
    Loaded = 'loaded',
    NotLoaded = 'notloaded',
    Unloaded = 'unloaded',
}

export enum IntegrationEvent {
    Trigger = 'trigger',
    ValueChange = 'itegration_value_change',
}

export enum MessageType {
    DeviceAction = 'nodered/device/action',
    DeviceTrigger = 'nodered/device/trigger',
    Discovery = 'nodered/discovery',
    Entity = 'nodered/entity',
    RemoveDevice = 'nodered/device/remove',
    SentenceTrigger = 'nodered/sentence',
    SentenceResponse = 'nodered/sentence_response',
    UpdateConfig = 'nodered/entity/update_config',
    Webhook = 'nodered/webhook',
}

export interface MessageBase {
    type: MessageType;
    server_id: string;
    node_id: string;
}

export interface IntegrationConstructor {
    clientEvents: ClientEvents;
    homeAssistant: HomeAssistant;
    state: State;
}

export interface Registered {
    /** Ends the subscription the discovery opened, if it opened one */
    unsubscribe?: SubscriptionUnsubscribe;
    /** Work to do once registered */
    onRegistered?: () => void;
}

/** Shows the result of a registration (registered or failed) on a status */
type ShowResult = (status: RegistrationStatus) => void;

enum Registration {
    Idle,
    InProgress,
    // The integration was loaded again while in progress
    Outdated,
}

export default abstract class Integration {
    #registration = Registration.Idle;
    #unsubscribe?: SubscriptionUnsubscribe;
    // Kept for statuses added later. Unset until a registration has succeeded or
    // failed, and again once that no longer holds: unload, disconnect or close
    #showLastResult?: ShowResult;

    protected readonly clientEvents: ClientEvents;
    protected readonly homeAssistant: HomeAssistant;
    protected notInstalledMessage =
        'Node-RED custom integration needs to be installed in Home Assistant for this node to function correctly.';

    protected registered = false;
    protected status: RegistrationStatus[] = [];

    public readonly state: State;

    constructor({
        clientEvents,
        homeAssistant,
        state,
    }: IntegrationConstructor) {
        this.clientEvents = clientEvents;
        this.homeAssistant = homeAssistant;
        this.state = state;
    }

    async init() {
        this.clientEvents.addListeners(this, [
            [ClientEvent.Close, this.#onHaClose],
            [ClientEvent.Integration, this.#onHaIntegration],
        ]);

        try {
            await this.state.ready;
        } catch {
            return;
        }
        if (this.state.isClosed()) return;
        if (this.isIntegrationLoaded) {
            await this.register();
        }
    }

    get isConnected(): boolean {
        return this.homeAssistant.isConnected;
    }

    get isIntegrationLoaded(): boolean {
        return this.homeAssistant.isIntegrationLoaded;
    }

    /** See Websocket.waitForIntegration */
    waitForIntegration(): Promise<boolean> {
        return this.homeAssistant.waitForIntegration();
    }

    get isRegistered(): boolean {
        return this.registered;
    }

    #onHaClose() {
        this.forgetRegistration();
    }

    async #onHaIntegration(type: IntegrationState) {
        switch (type) {
            case IntegrationState.Loaded:
                await this.register();
                break;
            case IntegrationState.Unloaded:
            case IntegrationState.NotLoaded:
                this.forgetRegistration();
                break;
        }
    }

    protected forgetRegistration() {
        this.registered = false;
        this.#showLastResult = undefined;
    }

    #setResult(showResult: ShowResult) {
        this.#showLastResult = showResult;
        this.status.forEach(showResult);
    }

    /** A registration is waiting for Home Assistant's reply */
    protected get isRegistering(): boolean {
        return this.#registration !== Registration.Idle;
    }

    protected async register(): Promise<void> {
        if (!this.isIntegrationLoaded) {
            this.logNode.error(this.notInstalledMessage);
            this.#setResult((status) =>
                status.setRegistrationFailed('home-assistant.status.error'),
            );
            return;
        }

        if (this.isRegistered) return;
        if (this.isRegistering) {
            this.#registration = Registration.Outdated;
            return;
        }

        try {
            do {
                this.#registration = Registration.InProgress;
                await this.#attemptRegistration();
            } while (
                this.#isOutdated &&
                !this.state.isClosed() &&
                this.isIntegrationLoaded
            );
        } finally {
            this.#registration = Registration.Idle;
        }
    }

    async #attemptRegistration(): Promise<void> {
        this.#unsubscribe = undefined;
        let registered: Registered;
        try {
            registered = await this.sendRegistration();
        } catch (err) {
            if (this.#isStale) return;

            this.#setResult((status) =>
                status.setRegistrationFailed(
                    'home-assistant.status.error_registering',
                ),
            );
            this.logNode.error(
                `Error registering entity. Error Message: ${this.getRegistrationErrorMessage(err)}`,
            );
            return;
        }

        if (this.#isStale) {
            // Home Assistant may have ended it already, which is an error here
            await registered.unsubscribe?.().catch(() => {});
            return;
        }

        this.#unsubscribe = registered.unsubscribe;
        registered.onRegistered?.();
        this.#setResult((status) => status.setRegistered());
        this.registered = true;
    }

    get #isOutdated(): boolean {
        return this.#registration === Registration.Outdated;
    }

    // The reply no longer counts
    get #isStale(): boolean {
        return (
            this.#isOutdated ||
            this.state.isClosed() ||
            !this.isIntegrationLoaded
        );
    }

    /** Send the discovery payload */
    protected abstract sendRegistration(): Promise<Registered>;

    /** The node that registration errors are logged on */
    protected abstract get logNode(): BaseNode;

    protected getRegistrationErrorMessage(err: unknown): string {
        return getErrorData(err).error.message;
    }

    protected async unsubscribe(): Promise<void> {
        await this.#unsubscribe?.();
        this.#unsubscribe = undefined;
    }

    protected abstract unregister(): Promise<void>;

    public setStatus(status: RegistrationStatus) {
        this.status.push(status);
        status.addNodeCloseListener(() => {
            this.status = this.status.filter((other) => other !== status);
        });
        this.#showLastResult?.(status);
    }

    public async sendUpdateConfig(
        serverId: string,
        nodeId: string,
        config: Record<string, string | string[] | number>,
    ) {
        const payload = {
            type: MessageType.UpdateConfig,
            server_id: serverId,
            node_id: nodeId,
            config,
        };
        try {
            await this.homeAssistant.websocket.send(payload);
        } catch (err) {
            if (isHomeAssistantApiError(err)) {
                throw new HomeAssistantError(
                    err,
                    'home-assistant.status.error',
                );
            }

            throw err;
        }
    }
}
