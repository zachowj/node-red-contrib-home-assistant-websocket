# Action

This node allows you to send a request to Home Assistant to perform specific actions. These actions could include tasks such as turning on a light (`light.turn_on`), selecting an option from a dropdown menu (`input_select.select_option`), or any other service call supported by Home Assistant. It serves as a bridge between Node-RED and Home Assistant, enabling automation flows to directly control devices or entities in your smart home setup.

::: tip Helpful Examples
[Action Tips and Tricks](/guides/action.md)
:::

## Configuration

### Action <Badge text="required"/>

- Type: `string`
- Accepts [Mustache Templates](/guides/mustache-templates.md)

Action to perform

### Floor

- Type: `an array of floor ids`
- Accepts [Mustache Templates](/guides/mustache-templates.md) for ids

A list of floor ids that will be used as targets for the action

### Area

- Type: `an array of area ids`
- Accepts [Mustache Templates](/guides/mustache-templates.md) for ids

A list of area ids that will be used as targets for the action

Custom ids can be inserted into the list by adding a `#` at the end of the id

### Device

- Type: `an array of device ids`
- Accepts [Mustache Templates](/guides/mustache-templates.md) for ids

A list of device ids that will be used as targets for the action

Custom ids can be inserted into the list by adding a `#` at the end of the id

### Entity

- Type: `an array of entity ids`
- Accepts [Mustache Templates](/guides/mustache-templates.md) for ids

A list of entity ids that will be used as targets for the action

### Label

- Type: `an array of label ids`
- Accepts [Mustache Templates](/guides/mustache-templates.md) for ids

A list of label ids that will be used as targets for the action

### Action Fields

- Type: `object`, one entry per included field

After you pick an action, the editor shows a form of that action's fields, built from Home Assistant's own description of the action. Required fields are always shown. An optional field has a checkbox, and a field that isn't ticked is never sent.

Each field takes a **fixed value** in a widget that fits the field (toggle, number box, entity picker, colour picker and so on), or a value from `msg`, `flow`, `global`, `env` or a JSONata expression. A fixed value is sent in the type you entered it, as a number, boolean, list, object or string. Fields for object, target, location and file selectors take a fixed value as JSON, in a JSON input with the Node-RED JSON editor; it is sent as the parsed value, and text that doesn't parse, including YAML, is flagged and kept as typed. An object field, such as the `command` of `remote.send_command`, also has a `str` type next to `json`: its text is sent as a plain string, so `123` or `true` stays a string. Switching from `str` to `json` quotes the text. Fixed text is sent exactly as typed, without [Mustache Templates](/guides/mustache-templates.md).

The `Data Override` property can override action fields. If data has a key with the same name as an action field, the value in data is sent instead of the field's value, so use data when you want to replace a field for a particular flow. A `msg.payload.data` value wins over both, for every selector, unless `Block Input Overrides` is on: then `msg.payload.data` is ignored.

The form marks each such field **Set in Data**; you can still edit it, but data's value is the one sent. A `media` field is also marked when data holds `media_content_id` or `media_content_type`. The mark follows the keys of JSON data, and of a JSONata expression only when it is a plain object with literal keys, such as `{"brightness_pct": payload}`; other expressions mark nothing. Values from `Merge Context` and `msg.payload.data` are only known when a message arrives, so they aren't marked.

A media field takes a content ID and a content type. The editor warns when either is missing from a ticked field, except where the action takes the ID alone, but the call is still sent as written. In a field that takes one value, a stored list or string is shown read-only and sent as it is; to replace it, switch the field to JSONata or untick it and use `data`.

A field that takes several media values, such as `attachments` of the `ai_task` actions, is a list: one row per value, each with its own content ID and content type, with buttons to add and remove rows, so no JSONata is needed. An imported list of media objects can be edited row by row, and keys the boxes don't show, such as `metadata`, stay with their row. A single stored value shows as one row and is saved as a list once you edit it. The warning covers every row. A value the rows can't hold, such as a string or a list of strings, is shown read-only and sent as it is.

A dropdown whose description ships a default that isn't one of its options starts on the first option instead. The `chat_id` field of the `telegram_bot` actions that edit, delete or react to a message takes one chat ID although Home Assistant describes a list, so a list holding one ID is sent as that ID.

For an action with a `media` field, such as `media_player.play_media`, data may also use the `media_content_id` and `media_content_type` keys. Setting either one overrides that part of the `media` field.

#### Supported selectors

| Selector                                                                                                                                                              | Widget and options                                                                                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `boolean`, `number`                                                                                                                                                   | Toggle, number box (a range shows as placeholder; the slider mode is not used).                                                                                                                                                                                                                                     |
| `text`                                                                                                                                                                | Text box, or a text area with `multiline`. `multiple` gives a list of strings. `type` (such as `password`), `prefix` and `suffix` are honoured.                                                                                                                                                                     |
| `select`                                                                                                                                                              | Dropdown, or checkboxes with `multiple`. `custom_value` adds free text next to the options, and `sort` orders them by label.                                                                                                                                                                                        |
| `button_toggle`                                                                                                                                                       | Dropdown of its options.                                                                                                                                                                                                                                                                                            |
| `entity`                                                                                                                                                              | Entity picker. Filtered by `filter` (`domain`, `integration`, `device_class`, `supported_features`), the legacy top-level `domain`, `include_entities` and `exclude_entities`.                                                                                                                                      |
| `area`, `floor`, `label`, `device`                                                                                                                                    | Pickers. Device filters are not applied.                                                                                                                                                                                                                                                                            |
| `date`, `time`, `datetime`, `duration`                                                                                                                                | Pickers. A duration is an amount box and a unit select, stored as one unit such as `{ minutes: 90 }`; it honours `enable_day`, `enable_millisecond` and `allow_negative`. A stored value with several units (`{ hours: 1, minutes: 5 }`) is kept as it is and shown as `1h 5m` in the box until you type an amount. |
| `color_rgb`, `color_temp`, `template`, `constant`                                                                                                                     | Colour picker, temperature box (in mired unless the field says kelvin; a value outside the field's limits gets a warning, and the targeted entity's range is not used), text area, fixed value.                                                                                                                     |
| `state`, `attribute`, `config_entry`, `app`, `addon`, `theme`, `conversation_agent`, `language`, `icon`, `statistic`, `country`, `backup_location`, `assist_pipeline` | Text box, most with suggestions (see below). Any text is accepted.                                                                                                                                                                                                                                                  |
| `object`, `target`, `location`, `file`                                                                                                                                | JSON.                                                                                                                                                                                                                                                                                                               |
| `media`                                                                                                                                                               | A content ID box and a content type box, or a list of them with `multiple`.                                                                                                                                                                                                                                         |
| Any other selector                                                                                                                                                    | A raw value input that starts on a JSONata expression, so the field is never hidden.                                                                                                                                                                                                                                |

A text box suggests values from Home Assistant where it can. Where the value is an ID, it shows the name under the box, and typing the full name stores the ID when only one suggestion has that name. With `multiple` there is a list of boxes, one per value:

- `state`, `attribute`: from the targeted entities.
- `config_entry`: the integration's config entries, by title.
- `app`, `addon`: the installed apps (add-ons), by name. Needs a Home Assistant installation with apps.
- `theme`, `conversation_agent`: those of Home Assistant.
- `language`: the languages the action lists, or those Home Assistant is translated into.
- `country`: the countries the action lists, if it does.
- `icon`: the icons your entities use.
- `statistic`: the entities with a state class.
- `backup_location`, `assist_pipeline`: no suggestions.

Config entries, apps, themes and conversation agents are read once per editor session. Reload the editor to see one you added since.

Field and section descriptions show `description_placeholders` filled in.

Under the action picker, the node shows what the action does (translated when Home Assistant has a translation) and a **?** link to the integration's documentation page. The link appears only when Home Assistant gives an http(s) page for the integration.

Not supported, by choice: the number slider mode, the `list` and `box` modes of select, a YAML mode for the whole form, and the `advanced` and `example` keys, which Home Assistant's own action form doesn't use either. Dedicated widgets for the generic JSON/YAML selectors, and context-aware options (a colour temperature range or device class taken from the targets), are not available yet.

A source that gives no value (a missing path, an empty expression, an unset environment variable) leaves the field out of the call. An empty string is sent.

When all targets are fixed, fields that none of the targeted entities support are hidden, as in Home Assistant. A target is not fixed when it is a template (`{{payload.id}}`), an environment variable (`${LIGHT}`) or the entity `all`; with any of these among the targets, every field shows. A field you have included stays visible, with a note, and is still sent.

A stored fixed value that its field can't show, such as `"00:05:00"` in a duration field or `"on"` in a boolean field, gets a warning that quotes the value and says how to replace it. Untick an optional field to stop sending it. Otherwise the value is kept and sent as it is, and the node stays valid.

A required field is marked with an asterisk on its label. One that data sets counts as filled. Without a value it shows no hint and doesn't make the node invalid, because `data` or the message can still supply it. Whenever the action's description is known when the message arrives and a required field is still missing after merging fields, data and targets, the node warns, once per action and field, and still sends the call. Home Assistant has the final say and answers with its own error. An invalid JSONata expression in a field marks the node invalid.

### Import from Home Assistant

The button beside the action picker opens a dialog. Paste one action step copied from an automation or script in Home Assistant, as YAML or JSON, with `action:` or the older `service:`. A list is accepted only when it holds exactly one step.

The import sets the action, the targets (a top-level `entity_id` counts as a target), the action fields and the data:

- Keys under `data:` that match a field of the action become fixed values, in their real type, when the field can show the value and send it unchanged. The one change is that a number written as a string, such as `"50"`, goes into a number field as `50`. A field whose selector the form does not support takes the value as a JSONata expression.
- Other keys, and any value containing `{{` or `{%`, go to data so templates keep working.
- A value the field can't show goes to data too, the same values that **Convert to fields** leaves there, such as `"on"` for a boolean field, `"00:05:00"` for a duration, `null`, `tomorrow` for a date or a string for a media field.
- Without the action's description (the server isn't connected or the action is unknown), all of `data:` goes to data.
- A templated `target:` value (for example `area_id: "{{ area }}"`) goes to data under its target key and is listed as `target.<key>` under data.
- When the node's data is a JSONata expression, the import keeps it. Matched keys still become action fields, and a value a field can't show becomes its JSONata expression, written as JSON. `null`, templated values and keys that match no field are listed as not imported.
- Other step keys, such as `alias`, `enabled`, `continue_on_error`, `response_variable` and `metadata`, are skipped and listed as not imported.

If the node already has values, the dialog asks before it replaces them. It then lists where each key went. Use Node-RED's undo to revert an import. The node never reads the clipboard by itself.

### Data Override

This, Merge Context and the alternate template tags option sit under **Advanced**, which starts folded unless the node has Data or a Merge Context. It folds again when **Convert to fields** leaves both empty.

- Type: `JSONata | JSON`
- Accepts [Mustache Templates](/guides/mustache-templates.md) when data type is JSON

JSON object to pass along, on top of the action fields. A key set in data overrides the action field of the same name.

#### Convert to fields

When data isn't empty, a **Convert to fields** button shows under it. It moves each key that names a field of the action into that field, ticks it, and replaces the value the form held, so the node sends the same call as before. The one change is that a number written as a string, such as `"50"`, goes into a number field as `50`. A field whose selector the form does not support takes the value as a JSONata expression. `media_content_id` and `media_content_type` move into the `media` field when data, or data with the field's fixed value, gives both. Use Cancel to undo.

These keys stay in data:

- A key that names no field of the action. `entity_id` and other target keys aren't turned into targets.
- A value containing `{{` or `{%`, or `<%` with the alternative template tags on.
- `null`.
- A string for a boolean field (also `"true"` and `"false"`), for a field that takes several values (it isn't split on commas), or for a target, location, media, file, duration or colour field.
- A string for a number field that isn't a number, or would be written differently as one, such as `"50.0"`.
- A value that isn't one of a dropdown's options, unless it takes custom values.
- A value of another type than the field takes, such as a number for a text field.
- A date, time or date-time that its box can't show, such as `tomorrow`, `5pm` or `2026-02-31`. The boxes show a date as `2026-03-04`, a time as `17:00` or `17:00:00` and a date-time as `2026-03-04 17:00:00`.
- A list holding one item for a field the action takes a single value for, such as `chat_id` of `telegram_bot.delete_message`.
- `media` together with `media_content_id` or `media_content_type`.

The button is disabled, with the reason beside it, when data doesn't parse (for example a template outside quotes) or no key can move, including when no action is picked or its fields aren't known.

##### JSONata data

JSONata data converts when it is a plain object with keys in quotes, such as `{"brightness_pct": payload, "transition": 2}`. The button is disabled for any other expression, such as a variable or a function call, for one with a key written twice, and for one that assigns a variable (`:=`) anywhere.

- A value written out, such as a number, a string or an object of those, follows the rules above.
- Any other value becomes a JSONata expression in its field. It stays in data for `chat_id` of `telegram_bot.delete_message`, since it may give a list holding one item.
- Keys that stay are kept as written, in the remaining expression.
- Node-RED runs an expression that names `msg` anywhere, in a string or comment too, against `msg` alone: `msg.payload` works and a bare `payload` gives nothing. In such data, an expression that doesn't name `msg` stays. If the remaining expression would no longer name `msg` while it holds an expression, the keys that name it stay too.

Two results differ after converting. An expression that gives `null` is sent as `null` from data, but left out from a field. An expression that gives nothing lets the value a field already held through from data, but sends nothing once the expression has replaced that value.

### Merge Context

- Type: `string`

If defined will attempt to merge the global and flow context variable into the config

### Alternative Template Tags

- Type: `boolean`

Will change the tags used for the mustache template to `<%` and `%>`

### Queue

- Type: `none | first | all | last`

Will store the first, last, or all messages received while disconnected from Home Assistant and send them once connected again

### Block Input Overrides

- Type: `boolean`
- Default: `true`

Stop `msg.payload` values from overriding local config

## Input

All properties need to be under `msg.payload`.

Sample input

```JSON
{
    "action": "light.turn_on",
    "target": {
        "floor_id": ["first_floor"],
        "area_id": ["kitchen"],
        "device_id": ["8932894082930482903"],
        "entity_id": ["light.kitchen", "switch.garage_light"],
        "label_id": ["outdoor_lights"]
    }
    "data": {
        "brightness_pct": 50
    }
}
```

#### Merging

If the incoming message has a `payload` property with `action` set it will override any config values if set.

The data sent with the action is built from these sources. All are optional, and a later one wins when a property exists in more than one:

1. Action fields
2. Data
3. Global and flow context from `Merge Context`
4. `msg.payload.data` (not used when `Block Input Overrides` is on)

If the incoming message has a `payload.target`, each target type in it (`floor_id`, `area_id`, `device_id`, `entity_id` or `label_id`) <strong>replaces</strong> the config value for that type. An empty list clears it. Types that aren't in the message keep their config value.

Targets are sent as targets, with one exception. Some actions, such as `logbook.log`, take `entity_id` as an action field: set it in the action fields or the data.

::: warning Removed in 2.0
If such an action gets a single `entity_id` string as a target, and the data has no `entity_id`, the node sends it in the data instead and warns. A list stays in the target, so the call fails if the action takes a single entity.
:::

Data and `msg.payload.data` must be objects (or empty), otherwise the node reports an input error naming the source. A `Merge Context` value that isn't an object is ignored. A `null` value is sent as `null`. Each source replaces whole top-level properties. Nothing is merged deeper, so a colour list in data replaces the field's list entirely. Field names with dots are kept as they are, never read as a path.

**Required check.** After merging, and whenever Home Assistant knows the action, the node warns, once per action and field, if a required field of the action is missing from the merged data and the targets. The call is still sent. A required field given by a target (such as `entity_id`), or moved from the target to the data, counts as present. If Home Assistant doesn't know the action (a custom action, or one not loaded yet), the check is skipped and the call is sent as it is. The check doesn't depend on action fields: a node with no action fields, where `data` holds everything, is checked the same way.

**Hidden fields.** A hidden field that isn't included is never reported as missing in the editor. A field you included that the targets don't support stays visible with a note. The runtime sends every included field, even one the editor would hide.

Action fields are resolved when the message arrives, before the queue, so a queued call carries the values of its own message. Stored fields are always sent, also when the action is templated or Home Assistant isn't connected.

::: warning Older releases
A flow with action fields imported into a release without this feature ignores the fields silently, and the action is sent without them. Use data when a flow has to run on older releases.
:::

### action

- Type: `string`

Action to call, as `domain.service`. The older `domain` and `service` properties were removed in version 1.0: a message with one of them gives an error, unless `Block Input Overrides` is on.

### data

- Type: `JSON Object`

Data to send with the action

### target

- Type: `JSON Object with floor_id, area_id, device_id, entity_id, and label_id as array properties`

Targets of the action

## Output

Value types:

- `config`: config properties of the node
- `results`: response from Home Assistant
- `sent data`: data sent to Home Assistant

The service call's context is available in JSONata output properties as
`$outputData("context")`. Use `$outputData("context").id` to get the context ID
for matching the action to the resulting Home Assistant state changes.

## References

<info-panel-only>

[External Docs](/node/action.md)

</info-panel-only>
