// Package entry point (consumed as source by name): re-exports every public component and type.

// Condition tree model
export type {
    BaseCondition,
    ConditionNode,
    ConditionValue,
    LogicalCondition,
} from './utils/condition-utils.js';

// Home Assistant data for the selectors
export type {
    HaArea,
    HaChoice,
    HaChoiceKind,
    HaDataKind,
    HaDataMap,
    HaDataSource,
    HaDevice,
    HaDisplayMode,
    HaDisplaySelector,
    HaEntity,
    HaEntityRegistryEntry,
    HaFloor,
    HaIcons,
    HaLabel,
    HaLoadKind,
    HaService,
    HaStateIcons,
    HaTag,
} from './data/ha-data-source.js';
export {
    getHaDataSource,
    HA_CHOICE_KINDS,
    setHaDataSource,
} from './data/ha-data-source.js';

// <ha-ws-entity-selector> and its registry base class
export { HaEntitySelector } from './components/HaSelector/HaEntitySelector.js';
export type { HaSelectorItem } from './components/HaSelector/HaRegistrySelector.js';
export { HaRegistrySelector } from './components/HaSelector/HaRegistrySelector.js';

// <ha-ws-accordion> and <ha-ws-accordion-item>
export {
    HaWsAccordion,
    HaWsAccordionItem,
} from './components/HaAccordion/HaAccordion.js';

// <ha-ws-dialog> and the dialogs built on it
export type {
    ActionImportCall,
    ActionImportError,
    ActionImportLabels,
    ActionImportLogic,
    ActionImportSummary,
} from './components/HaDialog/HaActionImportDialog.js';
export { HaActionImportDialog } from './components/HaDialog/HaActionImportDialog.js';
export { HaDiagnosticsDialog } from './components/HaDialog/HaDiagnosticsDialog.js';
export type { DialogButton } from './components/HaDialog/HaDialog.js';
export { HaDialog } from './components/HaDialog/HaDialog.js';
export type {
    StorageDialogLabels,
    StoreChoice,
} from './components/HaDialog/HaStorageDialog.js';
export { HaStorageDialog } from './components/HaDialog/HaStorageDialog.js';
export type {
    UpgradeDialogGroup,
    UpgradeDialogLabels,
    UpgradeDialogNode,
} from './components/HaDialog/HaUpgradeDialog.js';
export { HaUpgradeDialog } from './components/HaDialog/HaUpgradeDialog.js';
export type { ContextStores } from './utils/context-stores.js';

// <ha-ws-alert>
export type { AlertType } from './components/HaAlert/HaAlert.js';
export { HaAlert } from './components/HaAlert/HaAlert.js';

// <ha-ws-help-bar>
export { HaHelpBar } from './components/HaHelpBar/HaHelpBar.js';

// <ha-ws-integration-alert> and <ha-ws-expose-as>
export { HaExposeAs } from './components/HaExposeAs/HaExposeAs.js';
export { HaIntegrationAlert } from './components/HaIntegrationAlert/HaIntegrationAlert.js';

// <ha-ws-webhook-id>
export { HaWebhookId } from './components/HaWebhookId/HaWebhookId.js';
export type { NotifyDetail } from './utils/notify.js';

// <ha-ws-device-fields>
export type {
    DeviceCapability,
    DeviceField,
    DeviceFieldLabels,
} from './components/HaDeviceFields/HaDeviceFields.js';
export { HaDeviceFields } from './components/HaDeviceFields/HaDeviceFields.js';
export type {
    DeviceFormStored,
    DeviceFormValue,
} from './components/HaDeviceForm/HaDeviceForm.js';
export { HaDeviceForm } from './components/HaDeviceForm/HaDeviceForm.js';
export type { DeviceEvent, DeviceKind } from './data/ha-data-source.js';

// <ha-ws-entity-config-form>
export type { EntityConfigEntry } from './components/HaEntityConfigForm/HaEntityConfigForm.js';
export { HaEntityConfigForm } from './components/HaEntityConfigForm/HaEntityConfigForm.js';

// <ha-ws-issue-badge>
export { HaIssueBadge } from './components/HaIssueBadge/HaIssueBadge.js';

// <ha-ws-sidebar-panel> and its lists
export type {
    IssueListItem,
    IssueListLabels,
} from './components/HaSidebar/HaIssueList.js';
export { HaIssueList } from './components/HaSidebar/HaIssueList.js';
export type {
    ServerStatusItem,
    ServerStatusLabels,
} from './components/HaSidebar/HaServerStatusList.js';
export { HaServerStatusList } from './components/HaSidebar/HaServerStatusList.js';
export type { SidebarPanelLabels } from './components/HaSidebar/HaSidebarPanel.js';
export { HaSidebarPanel } from './components/HaSidebar/HaSidebarPanel.js';

// <ha-ws-device-selector>, -area-, -floor-, -label- and -action-selector
export { HaActionSelector } from './components/HaSelector/HaActionSelector.js';
export { HaAreaSelector } from './components/HaSelector/HaAreaSelector.js';
export { HaDeviceSelector } from './components/HaSelector/HaDeviceSelector.js';
export { HaFloorSelector } from './components/HaSelector/HaFloorSelector.js';
export { HaLabelSelector } from './components/HaSelector/HaLabelSelector.js';

// <ha-ws-action-form>
export type { ActionConvertStop } from './components/HaActionForm/HaActionConvert.js';
export { HaActionConvert } from './components/HaActionForm/HaActionConvert.js';
export type {
    ActionFormCurrent,
    ActionFormImport,
    ActionFormInputs,
    ActionFormLogic,
    ActionFormName,
    ActionFormRegistries,
    ActionFormValue,
    ActionFormView,
} from './components/HaActionForm/HaActionForm.js';
export { HaActionForm } from './components/HaActionForm/HaActionForm.js';

// <ha-ws-target-list>
export type {
    Targets,
    TargetType,
} from './components/HaTargetList/HaTargetList.js';
export {
    cleanTargets,
    HaTargetList,
} from './components/HaTargetList/HaTargetList.js';

// <ha-ws-conditions-editor>
export { HaConditionsEditor } from './components/HaConditionsEditor/HaConditionsEditor.js';
export type {
    BuiltinConditionType,
    ComparisonFieldDef,
    ConditionFieldDef,
    ConditionType,
    EntityFieldDef,
    ExpressionFieldDef,
    Operator,
    OperatorOption,
    PropertyFieldDef,
    SelectFieldDef,
    TypedPropertyFieldDef,
} from './utils/condition-types.js';
export {
    GET_ENTITIES_VALUE_TYPES,
    getEntitiesConditionTypes,
    isValidConditions,
} from './utils/condition-types.js';

// <ha-ws-conditions-node-editor>
export type {
    OutputItem,
    OutputValue,
} from './components/HaConditionsNodeEditor/HaConditionsNodeEditor.js';
export { HaConditionsNodeEditor } from './components/HaConditionsNodeEditor/HaConditionsNodeEditor.js';

// Form rows: <ha-ws-text-field>, <ha-ws-number-field>, <ha-ws-checkbox>, <ha-ws-select-field>,
// <ha-ws-compound-field> and the row shell they share
export { FormRow } from './components/FormRow/FormRow.js';
export { NRCheckbox } from './components/FormRow/NRCheckbox.js';
export { NRCompoundField } from './components/FormRow/NRCompoundField.js';
export { NRNumberField } from './components/FormRow/NRNumberField.js';
export { NRSelectField } from './components/FormRow/NRSelectField.js';
export { NRTextField } from './components/FormRow/NRTextField.js';

// <ha-ws-select>
export type { NRSelectItem } from './components/NRSelect/NRSelect.js';
export { NRSelect } from './components/NRSelect/NRSelect.js';

// <ha-ws-combobox>
export type { ComboboxSearch } from './components/NRCombobox/NRCombobox.js';
export { NRCombobox } from './components/NRCombobox/NRCombobox.js';
export type { ValueElement } from './utils/value-element.js';
export { ValueElementMixin } from './utils/value-element.js';

// <ha-ws-typed-input>
export type {
    AutoCompleteOption,
    TypedInputOption,
    TypedInputType,
} from './components/NRTypedInput/NRTypedInput.js';
export { NRTypedInput } from './components/NRTypedInput/NRTypedInput.js';

// <ha-ws-property-combobox>
export { HaPropertyCombobox } from './components/HaPropertyCombobox/HaPropertyCombobox.js';

// <ha-ws-editable-list>
export type {
    AddButton,
    AddMenu,
    RenderItem,
} from './components/NREditableList/NREditableList.js';
export { NREditableList } from './components/NREditableList/NREditableList.js';

// <ha-ws-string-list>, -entity-list and -attribute-list
export type { EntityAttribute } from './components/HaAttributeList/HaAttributeList.js';
export { HaAttributeList } from './components/HaAttributeList/HaAttributeList.js';
export { HaEntityList } from './components/HaEntityList/HaEntityList.js';
export { HaStringList } from './components/HaStringList/HaStringList.js';

// <ha-ws-state-constraint-list> and -custom-output-list
export { HaCustomOutputList } from './components/HaCustomOutputList/HaCustomOutputList.js';
export { HaStateConstraintList } from './components/HaStateConstraintList/HaStateConstraintList.js';
export type { Constraint, CustomOutput } from '@ha-websocket/migrations';

// <ha-ws-tag-list>
export { HaTagList } from './components/HaTagList/HaTagList.js';

// <ha-ws-rule-list>
export { HaRuleList } from './components/HaRuleList/HaRuleList.js';
export type { Rule } from '@ha-websocket/migrations';

// <ha-ws-output-properties>
export type { OutputProperty } from './components/NROutputProperties/NROutputProperties.js';
export { NROutputProperties } from './components/NROutputProperties/NROutputProperties.js';

// <ha-ws-anchored-popover>
export type { PopoverMode } from './components/AnchoredPopover/AnchoredPopover.js';
export { AnchoredPopover } from './components/AnchoredPopover/AnchoredPopover.js';

// <ha-ws-menu>
export type { MenuItem, MenuSelectDetail } from './components/NRMenu/NRMenu.js';
export { NRMenu } from './components/NRMenu/NRMenu.js';

// <ha-ws-listbox>
export type {
    ListboxItem,
    OptionSelectDetail,
} from './components/NRListbox/NRListbox.js';
export { NRListbox } from './components/NRListbox/NRListbox.js';

// Translation helper and typed `RED` adapter
export type { EditorEditOptions, NRSettings, RedAdapter } from './utils/red.js';
export { getRed } from './utils/red.js';
export { t } from './utils/translate.js';

// <ha-ws-field-form> and its widgets
export type { CheckboxGroupItem } from './components/HaFieldForm/HaCheckboxGroup.js';
export { HaCheckboxGroup } from './components/HaFieldForm/HaCheckboxGroup.js';
export { HaColorField } from './components/HaFieldForm/HaColorField.js';
export type { DateTimeKind } from './components/HaFieldForm/HaDateTimeField.js';
export { HaDateTimeField } from './components/HaFieldForm/HaDateTimeField.js';
export { HaDurationField } from './components/HaFieldForm/HaDurationField.js';
export { HaFieldForm } from './components/HaFieldForm/HaFieldForm.js';
export { HaMediaField } from './components/HaFieldForm/HaMediaField.js';
export { HaMediaList } from './components/HaFieldForm/HaMediaList.js';
export { HaStructuredField } from './components/HaFieldForm/HaStructuredField.js';
export { HaTextArea } from './components/HaFieldForm/HaTextArea.js';
export { HaTextList } from './components/HaFieldForm/HaTextList.js';
export type { FieldLabels } from './utils/field-labels.js';
export type {
    EntityFilter,
    FieldDef,
    FieldEntry,
    FieldSection,
    FieldSelector,
    FieldSource,
    FieldValue,
} from './utils/field-schema.js';
export { openDialog, whenNoDialog } from './utils/open-dialog.js';
export type { Suggestion } from './utils/suggestions.js';
