import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRNumberField';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/HaAccordion/HaAccordion';
import '@ha-websocket/editor-components/components/NRCombobox/NRCombobox';
import '@ha-websocket/editor-components/components/NREditableList/NREditableList';

import type { HaWsAccordionItem } from '@ha-websocket/editor-components/components/HaAccordion/HaAccordion';
import type { NRCombobox } from '@ha-websocket/editor-components/components/NRCombobox/NRCombobox';
import type { NREditableList } from '@ha-websocket/editor-components/components/NREditableList/NREditableList';
import type { ListboxItem } from '@ha-websocket/editor-components/components/NRListbox/NRListbox';
import { html } from '@ha-websocket/editor-components/template';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties, EditorRED } from 'node-red';

import { SelectorType } from '../../common/const';
import { NodeType } from '../../const';
import { element } from '../../editor/element';
import ha, { NodeCategory } from '../../editor/ha';
import { i18n, i18nPlain } from '../../editor/i18n';
import { onFieldChange, showRowsWhen } from '../../editor/node-red/fields';
import { adminGet } from '../../editor/node-red/requests';
import { notifyText } from '../../editor/notify';
import { formatDate } from '../../helpers/date';
import { normalizeBaseUrl } from '../../helpers/url';
import { isNodeRedEnvVar } from '../../helpers/utils';
import { Credentials } from '../../homeAssistant/index';
import { DateTimeFormatOptions } from '../../types/DateTimeFormatOptions';

declare const RED: EditorRED;

export { SelectorType } from '../../common/const';

export interface ConfigServerEditorNodeProperties extends EditorNodeProperties {
    version: number;
    addon: boolean;
    rejectUnauthorizedCerts: boolean;
    ha_boolean: string[];
    connectionDelay: boolean;
    cacheJson: boolean;
    heartbeat: boolean;
    heartbeatInterval: number;
    areaSelector: SelectorType;
    deviceSelector: SelectorType;
    entitySelector: SelectorType;
    statusSeparator: string;
    statusYear: DateTimeFormatOptions['year'] | 'hidden';
    statusMonth: DateTimeFormatOptions['month'] | 'hidden';
    statusDay: DateTimeFormatOptions['day'] | 'hidden';
    statusHourCycle: DateTimeFormatOptions['hourCycle'] | 'default';
    statusTimeFormat: 'h:m' | 'h:m:s' | 'h:m:s.ms';
    enableGlobalContextStore: boolean;
}

const ConfigServerEditor: EditorNodeDef<
    ConfigServerEditorNodeProperties,
    Credentials
> = {
    category: NodeCategory.Config,
    defaults: {
        name: { value: 'Home Assistant', required: false },
        version: { value: getCurrentVersion(NodeType.Server) },
        addon: { value: false },
        rejectUnauthorizedCerts: { value: true },
        ha_boolean: { value: ['y', 'yes', 'true', 'on', 'home', 'open'] },
        connectionDelay: { value: true },
        cacheJson: { value: true },
        heartbeat: { value: false },
        heartbeatInterval: {
            value: 30,
            validate: function (v: string) {
                const heartbeat = document.querySelector<HTMLInputElement>(
                    '#node-config-input-heartbeat',
                );
                return (
                    !heartbeat?.checked ||
                    (RED.validators.number()(v) && Number(v) >= 10)
                );
            },
        },
        areaSelector: { value: SelectorType.FriendlyName },
        deviceSelector: { value: SelectorType.FriendlyName },
        entitySelector: { value: SelectorType.FriendlyName },
        statusSeparator: { value: ': ' },
        statusYear: { value: 'hidden' },
        statusMonth: { value: 'short' },
        statusDay: { value: 'numeric' },
        statusHourCycle: { value: 'default' },
        statusTimeFormat: { value: 'h:m' },
        enableGlobalContextStore: { value: false },
    },
    credentials: {
        host: { type: 'text' },
        access_token: { type: 'text' },
    },
    icon: 'font-awesome/fa-home',
    label: function (): string {
        return this.name || 'Home Assistant';
    },
    oneditprepare: function () {
        ha.setup(this);
        element<HaWsAccordionItem>('connection-settings').label = i18n(
            'config-server.label.connection_settings',
        );
        element<HaWsAccordionItem>('config-settings').label = i18n(
            'config-server.label.config_settings',
        );
        element<HaWsAccordionItem>('ui-settings').label = i18n(
            'config-server.label.ui_settings',
        );
        const hostInput = element<NRCombobox>('node-config-input-host');
        hostInput.label = i18n('config-server.label.base_url');
        let hostSuggestions: Promise<ListboxItem[]> | undefined;
        hostInput.search = async (query) => {
            // past the browser's cache
            hostSuggestions ??= adminGet<ListboxItem[]>(
                'homeassistant/discover',
                { _: Date.now() },
            ).catch((error: unknown) => {
                hostSuggestions = undefined;
                throw error;
            });
            const normalizedQuery = query.toLowerCase();
            return (await hostSuggestions).filter(({ label, value }) =>
                `${label} ${value}`.toLowerCase().includes(normalizedQuery),
            );
        };

        if (this.rejectUnauthorizedCerts === false) {
            element<HTMLInputElement>('accept_unauthorized_certs').checked =
                true;
        }

        // Still need to check if host is hassio url for backward compatibility
        const addonBaseUrls = [
            'http://hassio/homeassistant',
            'http://supervisor/core',
        ];
        if (addonBaseUrls.includes(hostInput.value)) {
            element<HTMLInputElement>('node-config-input-addon').checked = true;
        }

        showRowsWhen(
            '#server-info',
            '#node-config-input-addon',
            (addon) => !addon,
        );
        showRowsWhen('.addon', '#node-config-input-addon', Boolean);
        showRowsWhen(
            '#node-config-input-heartbeatInterval',
            '#node-config-input-heartbeat',
            Boolean,
        );

        const timeFormats = element(
            'node-config-input-statusTimeFormat',
        ).querySelectorAll('option');
        onFieldChange<HTMLSelectElement>(
            '#node-config-input-statusHourCycle',
            ({ value }) => {
                const options: DateTimeFormatOptions = {
                    hour: 'numeric',
                    minute: 'numeric',
                };
                if (value && value !== 'default') {
                    options.hourCycle =
                        value as DateTimeFormatOptions['hourCycle'];
                }
                // each format adds to the one before it
                for (const option of timeFormats) {
                    switch (option.value) {
                        case 'h:m:s':
                            options.second = 'numeric';
                            break;
                        case 'h:m:s.ms':
                            options.second = 'numeric';
                            options.fractionalSecondDigits = 3;
                            break;
                        default:
                            break;
                    }
                    option.textContent = formatDate({
                        date: new Date(2022, 1, 1, 3, 4, 5, 6),
                        options,
                    });
                }
            },
            { immediate: true },
        );

        const haBooleanList =
            element<NREditableList<string>>('ha-boolean-list');
        const haBooleanLabel = i18n('config-server.label.state_boolean_list');
        haBooleanList.label = haBooleanLabel;
        haBooleanList.createItem = () => '';
        haBooleanList.renderItem = (value, _index, update) =>
            html`<input
                type="text"
                aria-label=${haBooleanLabel}
                .value=${value}
                @input=${(event: Event) =>
                    update((event.target as HTMLInputElement).value)}
            />`;
        haBooleanList.value = [...(this.ha_boolean || [])];
        element('node-config-dialog-edit-form').classList.add(
            'ha-config-server-editor',
        );
    },
    oneditsave: function () {
        const addon = element<HTMLInputElement>(
            'node-config-input-addon',
        ).checked;
        const host = element<NRCombobox>('node-config-input-host');
        const hostname = normalizeBaseUrl(host.value);
        // Save the normalized base URL, a trailing slash breaks the connection
        if (hostname) {
            host.value = hostname;
        }
        this.ha_boolean =
            element<NREditableList<string>>('ha-boolean-list').value;

        if (addon) {
            this.addon = true;
            this.rejectUnauthorizedCerts = true;
        } else {
            const parser = document.createElement('a');
            parser.href = hostname;

            if (hostname !== parser.origin && !isNodeRedEnvVar(hostname)) {
                notifyText(
                    i18nPlain('config-server.error.invalid_base_url_format', {
                        url: hostname,
                    }),
                );
            }

            // Save the inverse of the checkbox
            this.rejectUnauthorizedCerts = !element<HTMLInputElement>(
                'accept_unauthorized_certs',
            ).checked;
            this.connectionDelay = false;
        }
    },
};

export default ConfigServerEditor;
