import { expect, Page } from '@playwright/test';

import { SERVER_ID } from './env';
import {
    done,
    exportNode,
    openConfig,
    openNode,
    pickOption,
    test,
} from './helpers/editor';

/** Element id to its label and, for a type list, its types. */
type Fields = Record<string, [label: string, types?: string]>;

// The labels and type lists a tray sets up, which the round-trip check doesn't
// see
const TRAYS: Record<string, Fields> = {
    'action-empty': {
        'node-input-name': ['Name'],
        'ha-action': ['Action'],
        'target-list': ['Targets', 'entity device area floor label'],
        'action-data': ['Data override'],
        'node-input-data': ['Data override', 'jsonata json'],
        'node-input-mustacheAltTags': [
            'Use alternate template tags for the data override',
        ],
        'node-input-mergeContext': ['Merge context'],
        'node-input-queue': ['Queue'],
        'node-input-debugenabled': ['Show debug information'],
        'node-input-blockInputOverrides': ['Block input overrides'],
    },
    'api-default': {
        'node-input-name': ['Name'],
        'node-input-protocol': ['Protocol'],
        'node-input-method': ['Method'],
        'node-input-path': ['Path'],
        'api-data': ['Data'],
        'node-input-data': ['Data', 'jsonata json'],
        'node-input-responseType': ['Return'],
        'node-input-debugenabled': ['Show debug information'],
    },
    'render-template-default': {
        'node-input-name': ['Name'],
        'render-template-template-location': ['Template'],
        'node-input-templateLocation': ['Template', 'msg flow global none'],
        'render-template-results-location': ['Results'],
        'node-input-resultsLocation': ['Results', 'msg flow global'],
    },
    'fire-event-default': {
        'node-input-name': ['Name'],
        'node-input-event': ['Event'],
        'fire-event-data': ['Data'],
        'node-input-data': ['Data', 'json jsonata'],
    },
    'events-all-default': {
        'node-input-name': ['Name'],
        'node-input-eventType': ['Event type'],
        'events-all-event-data': ['Event data'],
        'node-input-eventData': ['Event data', 'json'],
        'node-input-waitForRunning': [
            'Output only after Home Assistant is running',
        ],
    },
    'events-calendar-default': {
        'node-input-name': ['Name'],
        'node-input-entityId': ['Calendar'],
        'node-input-eventType': ['Relative To'],
        'events-calendar-offset': ['Offset'],
        'node-input-offset': ['Offset', 'num jsonata'],
        'events-calendar-filter': ['Filter'],
        'node-input-filter': ['Filter', 'str jsonata'],
    },
    'events-state-default': {
        'node-input-name': ['Name'],
        'entity-list': ['Entities', 'entity substring regex'],
        'events-state-for': ['For'],
        'node-input-for': ['For', 'num jsonata flow global'],
        'node-input-outputInitially': ['Output on Connect'],
        'node-input-ignorePrevStateNull': ["Previous state doesn't exist"],
        'node-input-ignorePrevStateUnknown': ['Previous state is unknown'],
        'node-input-ignorePrevStateUnavailable': [
            'Previous state is unavailable',
        ],
        'node-input-ignoreCurrentStateUnknown': ['Current state is unknown'],
        'node-input-ignoreCurrentStateUnavailable': [
            'Current state is unavailable',
        ],
        'node-input-outputOnlyOnStateChange': [
            'Current state equals previous state',
        ],
    },
    'sensor-default': {
        'node-input-name': ['Name'],
        'node-input-mode': ['Mode'],
        'sensor-state-row': ['State'],
        'node-input-state': ['State', 'msg flow global jsonata str num bool'],
        'sensor-available-row': ['Available'],
        'node-input-available': ['Available', 'msg flow global bool jsonata'],
        attributes: ['Attribute key'],
        'node-input-inputOverride': ['Input Override'],
    },
    'binary-sensor-default': {
        'node-input-name': ['Name'],
        'node-input-mode': ['Mode'],
        'binary-sensor-state-row': ['State'],
        'node-input-state': ['State', 'msg flow global jsonata str num bool'],
        'binary-sensor-available-row': ['Available'],
        'node-input-available': ['Available', 'msg flow global bool jsonata'],
        attributes: ['Attribute key'],
        'node-input-inputOverride': ['Input Override'],
    },
    'number-default': {
        'node-input-name': ['Name'],
        'node-input-mode': ['Mode'],
        'value-row': ['Value'],
        'node-input-value': ['Value', 'msg flow global jsonata num'],
        'available-row': ['Available'],
        'node-input-available': ['Available', 'msg flow global bool jsonata'],
    },
    'select-default': {
        'node-input-name': ['Name'],
        'node-input-mode': ['Mode'],
        'value-row': ['Value'],
        'node-input-value': ['Value', 'msg flow global jsonata str'],
        'available-row': ['Available'],
        'node-input-available': ['Available', 'msg flow global bool jsonata'],
    },
    'text-default': {
        'node-input-name': ['Name'],
        'node-input-mode': ['Mode'],
        'value-row': ['Text'],
        'node-input-value': ['Text', 'msg flow global jsonata str'],
        'available-row': ['Available'],
        'node-input-available': ['Available', 'msg flow global bool jsonata'],
    },
    'time-entity-default': {
        'node-input-name': ['Name'],
        'node-input-mode': ['Mode'],
        'value-row': ['Value'],
        'node-input-value': ['Value', 'msg flow global jsonata str'],
        'available-row': ['Available'],
        'node-input-available': ['Available', 'msg flow global bool jsonata'],
    },
    'time-default': {
        'node-input-name': ['Name'],
        'node-input-entityId': ['Entity ID'],
        'node-input-property': ['Property'],
        'time-offset': ['Offset'],
        'node-input-offset': ['Offset', 'num jsonata'],
        'node-input-randomOffset': ['Randomize time within the offset'],
        'node-input-repeatDaily': ['Repeat Daily'],
        'node-input-sunday': ['Sunday'],
        'node-input-monday': ['Monday'],
        'node-input-tuesday': ['Tuesday'],
        'node-input-wednesday': ['Wednesday'],
        'node-input-thursday': ['Thursday'],
        'node-input-friday': ['Friday'],
        'node-input-saturday': ['Saturday'],
        'node-input-ignorePastDate': ['Ignore past date errors'],
    },
    'current-state-default': {
        'node-input-name': ['Name'],
        'node-input-entity_id': ['Entity ID'],
        'for-row': ['For'],
        'node-input-for': ['For', 'num jsonata msg flow global'],
        'node-input-blockInputOverrides': ['Block Input Overrides'],
    },
    'poll-state-default': {
        'node-input-name': ['Name'],
        'node-input-entityId': ['Entity ID'],
        'poll-state-updateInterval': ['Update Interval'],
        'node-input-updateInterval': ['Update Interval', 'num jsonata'],
        'node-input-outputOnChanged': ['Output on change'],
        'node-input-outputInitially': ['Output on connect'],
    },
    'sentence-list': {
        'node-input-name': ['Name'],
        'node-input-mode': ['Mode'],
        sentences: ['Sentences'],
        'node-input-triggerResponseType': ['Response Type'],
        'sentence-response-row': ['Response'],
        'node-input-response': ['Response', 'str jsonata msg flow global'],
        'node-input-triggerResponse': ['Response'],
        'node-input-responseTimeout': ['Timeout'],
    },
    'get-entities-default': {
        'node-input-name': ['Name'],
        'node-input-outputType': ['Output Type'],
        'node-input-outputEmptyResults': ['Send empty results'],
        'node-input-outputResultsCount': ['Max number of results'],
        output_location: ['Output location'],
        'node-input-outputLocation': ['Output location', 'msg flow global'],
    },
    'get-history-default': {
        'node-input-name': ['Name'],
        'get-history-entity': ['Entity ID'],
        'node-input-entityId': ['Entity ID'],
        'node-input-useRelativeTime': ['Use relative time'],
        'node-input-relativeTime': ['In the last'],
        'node-input-startDate': ['Start date'],
        'node-input-endDate': ['End date'],
        'node-input-flatten': ['Flatten results'],
        'node-input-outputType': ['Output type'],
        'get-history-output-location': ['Output location'],
        'node-input-outputLocation': ['Output location', 'msg flow global'],
    },
    'wait-until-default': {
        'node-input-name': ['Name'],
        'entity-list': ['Entities', 'entity substring regex'],
        'node-input-property': ['Wait until'],
        'node-input-value': [
            'value',
            'str num bool re jsonata msg flow global entity',
        ],
        'wait-until-timeout': ['Timeout'],
        'node-input-timeout': ['Timeout', 'num jsonata'],
        'node-input-checkCurrentState': ['Check against current state'],
        'node-input-blockInputOverrides': ['Block input overrides'],
    },
    'device-default': {
        'node-input-name': ['Name'],
        'node-input-deviceType': ['Type'],
        'ha-device': ['Device'],
        event: ['Trigger'],
    },
    'tag-lists': {
        'node-input-name': ['Name'],
        tags: ['Tags'],
        'ha-tag-update-tag-list': ['refresh tag list'],
        devices: ['Devices'],
    },
    'zone-default': {
        'node-input-name': ['Name'],
        'zone-entities': ['Entities'],
        'node-input-event': ['Event'],
        'zone-zones': ['Zones'],
    },
    'trigger-state-default': {
        'node-input-name': ['Name'],
        'entity-list': ['Entities', 'entity substring regex'],
        'node-input-stateType': ['State Type'],
        'constraint-list': ['Conditions'],
        'output-list': ['Custom outputs'],
        'node-input-outputInitially': ['Output on connect'],
        'node-input-enableInput': ['Enable input'],
        'node-input-debugEnabled': ['Show debug information'],
    },
    server: {
        'connection-settings': ['Connection Settings'],
        'node-config-input-name': ['Name'],
        'node-config-input-addon': ['Using the Home Assistant Add-on'],
        'node-config-input-connectionDelay': ['Delay connection attempts'],
        'node-config-input-host': ['Base URL'],
        'node-config-input-access_token': ['Access token'],
        accept_unauthorized_certs: ['Accept Unauthorized SSL Certificates'],
        'node-config-input-heartbeat': ['Enable heartbeat'],
        'node-config-input-heartbeatInterval': ['Heartbeat interval'],
        'config-settings': ['Config Settings'],
        'ha-boolean-list': ['State boolean'],
        'node-config-input-enableGlobalContextStore': [
            'Enable global context store',
        ],
        'ui-settings': ['UI Settings'],
        'node-config-input-cacheJson': ['Cache autocomplete results'],
        'node-config-input-areaSelector': ['Area Selector'],
        'node-config-input-deviceSelector': ['Device Selector'],
        'node-config-input-entitySelector': ['Entity Selector'],
        'node-config-input-statusSeparator': ['Separator'],
        'node-config-input-statusYear': ['Year'],
        'node-config-input-statusMonth': ['Month'],
        'node-config-input-statusDay': ['Day'],
        'node-config-input-statusHourCycle': ['Hour cycle'],
        'node-config-input-statusTimeFormat': ['Time format'],
    },
};

/**
 * The labelled lib elements of the open tray, and the tag refresh button, which
 * takes its label as its tooltip.
 */
const fields = (page: Page, form: string): Promise<Fields> =>
    page.evaluate((form) => {
        const found: Fields = {};
        for (const el of document.querySelectorAll<any>(`${form} *`)) {
            const refresh = el.id === 'ha-tag-update-tag-list';
            if (!refresh && !el.localName.startsWith('ha-ws-')) continue;
            const label = refresh ? el.getAttribute('aria-label') : el.label;
            if (!label) continue;
            found[el.id || el.localName] = el.types
                ? [
                      label,
                      el.types.map((type: any) => type.value ?? type).join(' '),
                  ]
                : [label];
        }
        return found;
    }, form);

for (const [id, expected] of Object.entries(TRAYS)) {
    test(`labels and type lists of ${id}`, async ({ editor }) => {
        const config = id === 'server';
        if (config) await openConfig(editor, SERVER_ID);
        else await openNode(editor, id);

        await expect
            .poll(() =>
                fields(
                    editor,
                    config ? '#node-config-dialog-edit-form' : '#dialog-form',
                ),
            )
            .toStrictEqual(expected);
    });
}

test('a picked none type is named and saved', async ({ editor }) => {
    await openNode(editor, 'render-template-default');
    const location = '#node-input-templateLocation';
    await pickOption(editor, location, 'msg.');
    await pickOption(editor, location, 'none');
    await expect(editor.locator(`${location} button`)).toHaveText('none');
    await done(editor);

    expect(await exportNode(editor, 'render-template-default')).toMatchObject({
        templateLocationType: 'none',
    });
});
