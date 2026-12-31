// The flow under test, at the node versions of package 0.89.1, so that the
// releases since can all load it. Newer packages migrate it.

export const SERVER_ID = 'ha-server';
export const WEBHOOK_ID = 'check_wire_webhook_0123456789';
export const SENTENCE = 'check the wire';
export const EVENT_TYPE = 'check_wire';

/** Where each node's output ends up. */
export const SINKS = {
    number: 'sink-number-listen',
    numberValue: 'sink-number-get',
    events: 'sink-events',
    sentence: 'sink-sentence',
    webhook: 'sink-webhook',
    device: 'sink-device',
};

const tab = 'flow';

const entityConfig = (id: string, entityType: string, name: string) => ({
    id,
    type: 'ha-entity-config',
    server: SERVER_ID,
    deviceConfig: '',
    name,
    version: 6,
    entityType,
    haConfig: [{ property: 'name', value: name }],
    resend: false,
    debugEnabled: false,
});

const payload = [
    {
        property: 'payload',
        propertyType: 'msg',
        value: '',
        valueType: 'value',
    },
];

export function flow(trigger: { device_id: string }) {
    const node = (
        id: string,
        type: string,
        version: number,
        sink: string | undefined,
        config: Record<string, unknown>,
    ) => ({
        id,
        type,
        version,
        z: tab,
        // a node without a position counts as a config node
        x: 100,
        y: 100,
        name: id,
        server: SERVER_ID,
        exposeAsEntityConfig: '',
        outputs: 1,
        outputProperties: payload,
        wires: [sink ? [sink] : []],
        ...config,
    });

    return [
        { id: tab, type: 'tab', label: 'Check' },
        {
            id: SERVER_ID,
            type: 'server',
            name: 'Home Assistant',
            version: 6,
            addon: false,
            rejectUnauthorizedCerts: true,
            ha_boolean: ['on'],
            connectionDelay: false,
            cacheJson: true,
            heartbeat: false,
            heartbeatInterval: 30,
            enableGlobalContextStore: false,
        },
        entityConfig('sensor-entity', 'sensor', 'wire sensor'),
        entityConfig('number-entity', 'number', 'wire number'),
        entityConfig('switch-entity', 'switch', 'wire switch'),
        node('sensor-node', 'ha-sensor', 1, undefined, {
            entityConfig: 'sensor-entity',
            mode: 'set',
            inputs: 1,
            state: 'payload',
            stateType: 'msg',
            available: 'true',
            availableType: 'bool',
            attributes: [
                { property: 'room', value: 'office', valueType: 'str' },
            ],
            inputOverride: 'allow',
            outputProperties: [],
        }),
        node('number-listen', 'ha-number', 2, SINKS.number, {
            entityConfig: 'number-entity',
            mode: 'listen',
            inputs: 0,
        }),
        node('number-get', 'ha-number', 2, SINKS.numberValue, {
            entityConfig: 'number-entity',
            mode: 'get',
            inputs: 1,
        }),
        node('events', 'server-events', 3, SINKS.events, {
            exposeAsEntityConfig: 'switch-entity',
            eventType: EVENT_TYPE,
            eventData: '',
            waitForRunning: true,
            outputProperties: [
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'eventData',
                },
            ],
        }),
        node('sentence', 'ha-sentence', 2, SINKS.sentence, {
            mode: 'trigger',
            inputs: 0,
            sentences: [SENTENCE],
            response: '',
            responseType: 'jsonata',
            triggerResponse: 'Done',
            triggerResponseType: 'fixed',
            responseTimeout: 1000,
            outputProperties: [
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'triggerId',
                },
            ],
        }),
        node('webhook', 'ha-webhook', 3, SINKS.webhook, {
            webhookId: WEBHOOK_ID,
            method_get: false,
            method_head: false,
            method_post: true,
            method_put: false,
            payloadLocation: false,
            payloadLocationType: false,
            headersLocation: false,
            headersLocationType: false,
            outputProperties: [
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'data',
                },
            ],
        }),
        node('device', 'ha-device', 1, SINKS.device, {
            deviceType: 'trigger',
            device: trigger.device_id,
            event: trigger,
            capabilities: [],
            inputs: 0,
            outputProperties: [
                {
                    property: 'payload',
                    propertyType: 'msg',
                    value: '',
                    valueType: 'eventData',
                },
            ],
        }),
        ...Object.values(SINKS).map((id) => ({
            id,
            type: 'junction',
            z: tab,
            x: 300,
            y: 100,
            wires: [[]],
        })),
    ];
}
