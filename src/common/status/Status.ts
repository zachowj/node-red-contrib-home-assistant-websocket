import { NodeStatus } from 'node-red';

import { RED } from '../../globals';
import { formatDate } from '../../helpers/date';
import { i18nKeyandParams } from '../../types/i18n';
import { BaseNode, ServerNodeConfig } from '../../types/nodes';
import { isTranslationKey } from '../errors/BaseError';
import { NodeEvent } from '../events/Events';
import { getStatusOptions } from './helpers';

export enum StatusColor {
    Blue = 'blue',
    Green = 'green',
    Grey = 'grey',
    Red = 'red',
    Yellow = 'yellow',
}

export enum StatusShape {
    Dot = 'dot',
    Ring = 'ring',
}

/** Says whether a node is enabled. An exposed node's is its `ExposedNode` */
export interface EnabledState {
    readonly isEnabled: boolean;
}

/** Shows the results of registering a node, or its entity, in Home Assistant */
export interface RegistrationStatus {
    /** Call `callback` when the node showing this status closes */
    addNodeCloseListener(callback: () => void): void;
    /** Home Assistant accepted the registration */
    setRegistered(): void;
    setRegistrationFailed(text: i18nKeyandParams): void;
}

export interface StatusOptions {
    /**
     * Says what the node waits for, such as its next run, and not something
     * that happened. A lost connection or a standing problem shows instead.
     * Setting no status says the node no longer waits.
     */
    isIdle?: boolean;
}

export interface StatusConstructor<T extends BaseNode = BaseNode> {
    config: ServerNodeConfig;
    /** Whether to show "disabled". Without one, the node is always enabled */
    enabledState?: EnabledState;
    node: T;
}

export default class Status<
    T extends BaseNode = BaseNode,
> implements RegistrationStatus {
    readonly #enabledState?: EnabledState;

    protected readonly config: ServerNodeConfig;
    protected lastStatus: NodeStatus = {};
    protected readonly node: T;

    constructor(props: StatusConstructor<T>) {
        this.config = props.config;
        this.#enabledState = props.enabledState;
        this.node = props.node;
    }

    public addNodeCloseListener(callback: () => void): void {
        this.node.on(NodeEvent.Close, () => callback());
    }

    /** Shows "disabled" or the last status, after the enabled state changed */
    public refresh(): void {
        this.updateStatus(this.lastStatus);
    }

    get #isNodeEnabled(): boolean {
        return this.#enabledState?.isEnabled ?? true;
    }

    protected get dateString(): string {
        const separator = this.config?.statusSeparator ?? '';
        const date = formatDate({
            options: getStatusOptions(this.config),
        });

        return `${separator}${date}`;
    }

    protected translateText(data: i18nKeyandParams): string {
        const [key, params] = Array.isArray(data) ? data : [data, undefined];
        const message = isTranslationKey(key) ? RED._(key, params) : key;

        return `${message} ${this.dateString}`;
    }

    protected createErrorStatus(text: i18nKeyandParams): NodeStatus {
        return {
            fill: StatusColor.Red,
            shape: StatusShape.Ring,
            text: this.translateText(text),
        };
    }

    protected createSuccessStatus(text: i18nKeyandParams): NodeStatus {
        return {
            fill: StatusColor.Green,
            shape: StatusShape.Dot,
            text: this.translateText(text),
        };
    }

    protected updateStatus(status: NodeStatus): void {
        if (!this.#isNodeEnabled) {
            status = {
                fill: StatusColor.Grey,
                shape: StatusShape.Dot,
                text: 'home-assistant.status.disabled',
            };
        }

        this.node.status(status);
    }

    // Only `EventsStatus` knows of the connection and standing problems
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    public set(status: NodeStatus = {}, _options?: StatusOptions): void {
        if (this.#isNodeEnabled) {
            this.lastStatus = status;
        }

        this.updateStatus(status);
    }

    public setText(text = '', options?: StatusOptions): void {
        this.set({ text }, options);
    }

    public setError(
        text: i18nKeyandParams = 'home-assistant.status.error',
    ): void {
        this.set(this.createErrorStatus(text));
    }

    public setFailed(
        text: i18nKeyandParams = 'home-assistant.status.failed',
    ): void {
        this.set(this.createErrorStatus(text));
    }

    public setSending(
        text: i18nKeyandParams = 'home-assistant.status.sending',
        options?: StatusOptions,
    ): void {
        this.set(
            {
                fill: StatusColor.Yellow,
                shape: StatusShape.Dot,
                text: this.translateText(text),
            },
            options,
        );
    }

    public setSuccess(
        text: i18nKeyandParams = 'home-assistant.status.success',
        options?: StatusOptions,
    ): void {
        this.set(this.createSuccessStatus(text), options);
    }

    public setRegistered(): void {
        this.setSuccess('home-assistant.status.registered');
    }

    public setRegistrationFailed(text: i18nKeyandParams): void {
        this.setFailed(text);
    }

    public setWaiting(text: i18nKeyandParams): void {
        this.set({
            fill: StatusColor.Yellow,
            shape: StatusShape.Ring,
            text: this.translateText(text),
        });
    }

    public setUnavailable(
        text: i18nKeyandParams = 'home-assistant.status.unavailable',
    ): void {
        this.set({
            fill: StatusColor.Yellow,
            shape: StatusShape.Ring,
            text: this.translateText(text),
        });
    }
}
