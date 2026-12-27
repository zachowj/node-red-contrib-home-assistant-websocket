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

export interface StatusConstructor<T extends BaseNode = BaseNode> {
    config: ServerNodeConfig;
    /** Whether to show "disabled". Without one, the node is always enabled */
    enabledState?: EnabledState;
    node: T;
}

export default class Status<T extends BaseNode = BaseNode> {
    readonly #enabledState?: EnabledState;

    protected readonly config: ServerNodeConfig;
    protected lastStatus: NodeStatus = {};
    protected readonly node: T;

    constructor(props: StatusConstructor<T>) {
        this.config = props.config;
        this.#enabledState = props.enabledState;
        this.node = props.node;
    }

    /** Call `callback` when the node showing this status closes */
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

    public set(status: NodeStatus = {}): void {
        if (this.#isNodeEnabled) {
            this.lastStatus = status;
        }

        this.updateStatus(status);
    }

    public setText(text = ''): void {
        this.set({ text });
    }

    public setError(
        text: i18nKeyandParams = 'home-assistant.status.error',
    ): void {
        this.set({
            fill: StatusColor.Red,
            shape: StatusShape.Ring,
            text: this.translateText(text),
        });
    }

    public setFailed(
        text: i18nKeyandParams = 'home-assistant.status.failed',
    ): void {
        this.set({
            fill: StatusColor.Red,
            shape: StatusShape.Ring,
            text: this.translateText(text),
        });
    }

    public setSending(
        text: i18nKeyandParams = 'home-assistant.status.sending',
    ): void {
        this.set({
            fill: StatusColor.Yellow,
            shape: StatusShape.Dot,
            text: this.translateText(text),
        });
    }

    public setSuccess(
        text: i18nKeyandParams = 'home-assistant.status.success',
    ): void {
        this.set({
            fill: StatusColor.Green,
            shape: StatusShape.Dot,
            text: this.translateText(text),
        });
    }

    /** Home Assistant accepted the registration of the node or its entity */
    public setRegistered(): void {
        this.setSuccess('home-assistant.status.registered');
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
