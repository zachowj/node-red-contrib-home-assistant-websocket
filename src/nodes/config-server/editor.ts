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
import { i18n } from '../../editor/i18n';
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
                return (
                    !$('#node-config-input-heartbeat').is(':checked') ||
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
        const $addon = $('#node-config-input-addon');
        const $host = $('#node-config-input-host');
        const hostInput = element<NRCombobox>('node-config-input-host');
        hostInput.label = i18n('config-server.label.base_url');
        let hostSuggestions: Promise<ListboxItem[]> | undefined;
        hostInput.search = async (query) => {
            hostSuggestions ??= new Promise<ListboxItem[]>(
                (resolve, reject) => {
                    $.ajax({
                        dataType: 'json',
                        url: '/homeassistant/discover',
                        cache: false,
                    })
                        .done((data: ListboxItem[]) => resolve(data))
                        .fail((_xhr, status, error) =>
                            reject(new Error(String(error || status))),
                        );
                },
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
            $('#accept_unauthorized_certs').prop('checked', true);
        }

        // Still need to check if host is hassio url for backward compatibility
        const addonBaseUrls = [
            'http://hassio/homeassistant',
            'http://supervisor/core',
        ];
        if (addonBaseUrls.includes($host.val() as string)) {
            $addon.prop('checked', true);
        }

        function updateAddon() {
            $('#server-info').toggle(!$addon.prop('checked'));
            $('.addon').toggle($addon.prop('checked'));
        }
        updateAddon();
        $addon.on('click', function () {
            updateAddon();
        });

        $('#node-config-input-heartbeat').on(
            'change',
            function (this: HTMLInputElement) {
                $('#heartbeatIntervalRow').toggle(this.checked);
            },
        );

        $('#node-config-input-statusHourCycle')
            .on('change', function () {
                const options: DateTimeFormatOptions = {
                    hour: 'numeric',
                    minute: 'numeric',
                };
                const value = $(this).val();
                if (value && value !== 'default') {
                    options.hourCycle =
                        value as DateTimeFormatOptions['hourCycle'];
                }
                $('#node-config-input-statusTimeFormat')
                    .children()
                    .each(function () {
                        const $this = $(this);
                        switch ($this.val()) {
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
                        const datetime = formatDate({
                            date: new Date(2022, 1, 1, 3, 4, 5, 6),
                            options,
                        });
                        $this.text(datetime);
                    });
            })
            .trigger('change');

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
        $('#node-config-dialog-edit-form').addClass('ha-config-server-editor');
    },
    oneditsave: function () {
        const addon = $('#node-config-input-addon').is(':checked');
        const $host = $('#node-config-input-host');
        const hostname = normalizeBaseUrl($host.val() as string);
        // Save the normalized base URL, a trailing slash breaks the connection
        if (hostname) {
            $host.val(hostname);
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
                RED.notify('Invalid format of Base URL: ' + hostname);
            }

            // Save the inverse of the checkbox
            this.rejectUnauthorizedCerts = !$(
                '#accept_unauthorized_certs',
            ).prop('checked');
            this.connectionDelay = false;
        }
    },
};

export default ConfigServerEditor;
