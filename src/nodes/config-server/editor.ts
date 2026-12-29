import '@ha-websocket/editor-components/components/FormRow/NRCheckbox';
import '@ha-websocket/editor-components/components/FormRow/NRNumberField';
import '@ha-websocket/editor-components/components/FormRow/NRSelectField';
import '@ha-websocket/editor-components/components/FormRow/NRTextField';
import '@ha-websocket/editor-components/components/HaAccordion/HaAccordion';
import '@ha-websocket/editor-components/components/NRCombobox/NRCombobox';
import '@ha-websocket/editor-components/components/HaStringList/HaStringList';

import type { HaStringList } from '@ha-websocket/editor-components/components/HaStringList/HaStringList';
import type { NRCombobox } from '@ha-websocket/editor-components/components/NRCombobox/NRCombobox';
import { getCurrentVersion } from '@ha-websocket/migrations';
import { EditorNodeDef, EditorNodeProperties, EditorRED } from 'node-red';

import { SelectorType } from '../../common/const';
import { NodeType } from '../../const';
import { element, findConfigField } from '../../editor/element';
import ha, { NodeCategory } from '../../editor/ha';
import { createHostSearch } from '../../editor/hostSearch';
import { i18nPlain } from '../../editor/i18n';
import { followFields } from '../../editor/node-red/fields';
import { notifyText } from '../../editor/notify';
import { Credentials } from '../../homeAssistant/index';
import { DateTimeFormatOptions } from '../../types/DateTimeFormatOptions';
import { editorRules, isAddonUrl } from './editorRules';
import { hasBaseUrlFormat, hostToSave, savedFlags } from './editorSave';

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
                const heartbeat = findConfigField('heartbeat', this.id);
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
        const host = element<NRCombobox>('node-config-input-host');
        host.search = createHostSearch();

        if (this.rejectUnauthorizedCerts === false) {
            element<HTMLInputElement>('accept_unauthorized_certs').checked =
                true;
        }

        // Still need to check if host is hassio url for backward compatibility
        if (isAddonUrl(host.value)) {
            element<HTMLInputElement>('node-config-input-addon').checked = true;
        }

        followFields(['statusHourCycle'], editorRules);

        element<HaStringList>('ha-boolean-list').value = [
            ...(this.ha_boolean || []),
        ];
    },
    oneditsave: function () {
        const addon = element<HTMLInputElement>(
            'node-config-input-addon',
        ).checked;
        const host = element<NRCombobox>('node-config-input-host');
        const hostname = hostToSave(host.value);
        host.value = hostname;
        this.ha_boolean = element<HaStringList>('ha-boolean-list').value;

        if (!addon && !hasBaseUrlFormat(hostname)) {
            notifyText(
                i18nPlain('config-server.error.invalid_base_url_format', {
                    url: hostname,
                }),
            );
        }
        Object.assign(
            this,
            savedFlags(
                addon,
                element<HTMLInputElement>('accept_unauthorized_certs').checked,
            ),
        );
    },
};

export default ConfigServerEditor;
