# Get Entities

The Get Entities node retrieves entities based on specific search criteria, with three different output options. This node is useful for filtering and finding entities that match certain conditions, such as all lights that are currently on, or sensors reporting a specific range of values.

## Configuration

### Conditions

- Type: `condition tree`

Every entity is tested against the conditions, and the node finds those that pass. Without conditions it finds every entity. Add one with **+ Add Condition**; **+ Add Group**, which nests conditions, appears once there is one.

A group stops being evaluated once its result is known: an `and` group at its first failure, and an `or` or `not` group at its first pass. So put a condition that can report an error, such as a JSONata one, after those that rule entities out.

#### Condition types

- **Entity being tested**: a property of the current state of the entity being tested, for example `state`, `entity_id` or `attributes.brightness`. It also has the **in group** operator, which passes when the property is one of a group's members. Pick the group, or take its entity ID from somewhere else, such as `msg`.
- **Device**, **Area**, **Floor**, **Label**: a property of the device, area, floor or labels of the entity being tested. See [below](#device-area-floor-and-label-conditions).
- **Entity State**: a property of another entity's current state.
- **JSONata**: an expression that passes only when its result is `true`. `$entity()` returns the state of the entity being tested, and the input message's properties can be used by name, such as `payload`.

An enabled **Entity State** condition that names an entity Home Assistant doesn't have is listed as an issue in the Home Assistant sidebar, and cleared once the entity appears.

Values of the entity being tested, and of Entity State conditions, are compared the way [current state's conditions](/node/current-state.md#conditions) compare them, with the same [casts](/node/current-state.md#cast). A value to compare with can also be a property of the input message (`msg`), or of the entity being tested (`entity.`).

#### Testing the message or context

Get entities has no Context condition. To test a value that isn't the entity's, such as to skip a condition when the message asks for it, use a JSONata condition:

- A message property: `payload.mode = "all"`
- A `flow` or `global` context value: `$flowContext("mode") = "all"` or `$globalContext("mode") = "all"`

#### Device, Area, Floor and Label conditions

These have their own operators, and compare in their own way:

- `contains` and `does not contain` search for part of a text, such as `House` in `House Lights`. An empty value fails both.
- `in` and `not in` split one value on commas, and never match part of a text. A value that resolves to a list, such as one from `msg` or JSONata, counts as each of its items, which aren't split.
- `aliases` is a list, and is tested with `in` and `not in`: `in` passes when any alias is one of the values, and `not in` when none is. A message can also send `contains`, which passes when one alias is the whole value.
- Numbers, such as a floor's `level`, are compared as text, except by `>`, `>=`, `<` and `<=`, which the editor offers for `level`. They compare numbers, and fail a `null` level.
- The editor offers a property only the operators that can make a difference: no `is null` or `is not null` for one that is never `null` (an ID, `aliases`, or the `name` of an area, floor or label), and no `contains`, `does not contain` or `starts with` for `level`. A message, or a flow saved with one, can still use them.
- A condition fails, whatever the operator, for an entity without that device, area, floor or property. A property that is `null`, such as the `name_by_user` of a device that was never renamed, is compared like any other value.
- An Area or Floor condition uses the entity's own area when it has one. Otherwise it uses the device's area. A child device with no area of its own counts as being in its parent's area.
- A Label condition passes when a label of the entity, its device or its area matches. With `is not`, `does not contain` or `not in` it passes only when none of them does, so it also finds entities without labels. An entity that isn't in the entity registry fails.

::: tip Upgrading from 0.x
The rules of earlier versions are converted to conditions when a flow is upgraded, and find the same entities. Compared with 0.x, some of them behave differently:

- The greater than and less than operators only compare numbers. Text always fails.
  - A saved rule that compared `last_changed` or `last_updated` with typed text, or a plain `msg`, `flow` or `global` path, is converted to a JSONata condition that does the same. In `msg.payload.rules` or a new condition, use JSONata, for example `$toMillis($entity().last_changed) < $millis() - 86400000` for entities that haven't changed in the last 24 hours.
- `timeSinceChangedMs` is no longer added to the entities, so an output entity doesn't have it. A saved rule that compared it with a typed value, or a plain `msg`, `flow` or `global` path, is converted to a JSONata condition. Any other rule that reads it, such as one in `msg.payload.rules`, needs `last_changed` instead.
- `contains` and `does not contain` rules on a text, such as a label's `name`, used to find nothing. They now search the text.
- `in` rules on `aliases` used to find nothing, as did `does not include` rules. Both now test the aliases.
- `contains` and `does not contain` rules on `aliases` become `in` and `not in`, which split their value on commas.
- `is` and `is not` with a `msg`, `flow`, `global` or JSONata number compare as numbers, so `5` matches the state `"5"`.
- A label rule with `is not` or `does not include` now matches only when none of the entity's labels, its device's or its area's match, so it also finds entities without labels. Before, one other label was enough.
- A device or floor rule with `is not` also finds a `null` value, such as the `name_by_user` of a device that was never renamed, and a floor `level` of `0`. Before, neither matched any rule.
- A floor `level` typed as text now matches the number.
- `starts with` on a property that isn't text, such as a number attribute, compares it as text instead of reporting an error.
- `in` with a value that isn't set finds nothing, and `not in` finds every entity that has the property, instead of reporting an error.
- An empty regex matches nothing instead of everything.

A rule that was left without a property reported an error. As a condition it finds nothing, and the editor marks the node until the condition is completed or removed.

:::

### Property

Autocomplete is available for all properties currently set on loaded entities.

## Inputs

### Payload

- **Type**: `Object`

Override the configuration values by passing in a property with a valid value.

- `conditions` (object or array): replaces the node's [conditions](#conditions), and wins over `rules`. Takes the same forms and format as [wait until's `payload.conditions`](/node/wait-until.md#payload-conditions), where `trigger_entity` means the entity being tested, except that `context` conditions give an error. A `trigger_entity` condition can also use the `in_group` operator, with the entity ID of a group as its value.
  - It can also hold `device`, `area`, `floor` and `label` conditions. Each has a `property`, an `operator` (`is`, `is_not`, `contains`, `does_not_contain`, `in`, `not_in`, `starts_with`, `gt`, `gte`, `lt`, `lte`, `is_null`, `is_not_null`) and one value in `values`, which `is_null` and `is_not_null` can leave out, such as `{ "condition": "area", "property": "name", "operator": "is", "values": [{ "value": "Kitchen", "valueType": "str" }] }`. The properties are the ones the editor offers.
- `rules` (array): deprecated, and **will be removed in 2.0**. Use `conditions`. Rules find the same entities, except that `contains` also searches a text, and the node logs a warning and is listed with the Home Assistant issues. Ignored when `conditions` is sent.
  - `condition`: string (e.g., `state_object`, `label_registry`, `area_registry`, `device_registry`, `floor_registry`)
  - `property`: string
  - `logic`: string
  - `value`: string
  - `valueType`: string
- `outputType`: string
- `outputEmptyResults`: boolean
- `outputLocationType`: string
- `outputLocation`: string
- `outputResultsCount`: number

#### Example

To retrieve all entities with the device class `battery` on the `First floor` that are not labeled `not replaceable`, include the following in the `payload` property of the message:

```json
{
  "conditions": [
    {
      "condition": "trigger_entity",
      "property": "attributes.device_class",
      "operator": "is",
      "values": [{ "value": "battery", "valueType": "str" }]
    },
    {
      "condition": "floor",
      "property": "name",
      "operator": "is",
      "values": [{ "value": "First floor", "valueType": "str" }]
    },
    {
      "condition": "label",
      "property": "name",
      "operator": "is_not",
      "values": [{ "value": "not replaceable", "valueType": "str" }]
    }
  ]
}
```

## Outputs

### Array

- **Type**: `Array`

Returns an array of state objects based on the search criteria and sends them to the specified output location.

### Count

- **Type**: `number`

Returns the total count of valid entities.

### Random

- **Type**: `Object | Array`

Returns a random object or array from the available state objects. If `One Max Results` is selected, it will return a single object; otherwise, it will return an array of state objects.

### Split

- **Type**: `msg.part`

Sends a separate message for each state object, similar to the output of a split node.

## State Object Format

Sample output when the output type is an array:

```json
[
  {
    "entity_id": "light.kitchen",
    "state": "on",
    "attributes": {
      "brightness": 243,
      "friendly_name": "Kitchen Light",
      "supported_features": 33,
      "icon": "mdi:light-switch"
    },
    "last_changed": "2019-12-29T05:38:53.016984+00:00",
    "last_updated": "2019-12-29T05:38:53.016984+00:00",
    "context": {
      "id": "6c16e348494c42fb8c8e8bda92b20fb2",
      "parent_id": null,
      "user_id": null
    }
  }
]
```

### entity_id

- **Type**: `string`

The entity to which this state belongs.

### state

- **Type**: `string`

The main attribute state value, such as 'on', 'off', 'home', 'open', 'closed', etc.

### attributes

- **Type**: `Object`

Supported attributes of the state as set by Home Assistant.

### last_changed

- **Type**: `string`

ISO Date string representing the last time the entity state changed.

### last_updated

- **Type**: `string`

ISO Date string representing the last time the entity state was updated.

### context

- **Type**: `Object`

Information about who or what last changed the state of this entity.

## Examples

<InfoPanelOnly>

[link](https://zachowj.github.io/node-red-contrib-home-assistant-websocket/node/get-entities.html#examples)

</InfoPanelOnly>

<DocsOnly>

### Example 1

Get a notification when you leave if any doors or windows are left open. Use the `get entities` node to get a list of entity IDs (e.g., `binary_sensor.front_door`, `binary_sensor.back_door`, `binary_sensor.front_window`, `binary_sensor.back_window`) where the state is `open`. The entities are returned with the output `Split`, sending a message for each valid entity. A template node can then format the payload into the entity's friendly name, and the messages can be joined back into one payload using the `join` node.

![screenshot](./images/get-entities_03.png)

@[code](@examples/node/get-entities/example_01.json)

### Example 2

Create a vacation or away script to randomly turn on lights around your home. Use an `inject` node (or your preferred timer node) and the `get entities` node to randomly choose an entity from the criteria where `entity_id` starts with `light.`.

![screenshot](./images/get-entities_02.png)

@[code](@examples/node/get-entities/example_02.json)

### Example 3

Join pre-defined messages based on separate entity states. Use the `get entities` and `function` nodes with the `Array` output option.

![screenshot](./images/get-entities_01.png)

@[code](@examples/node/get-entities/example_03.json)

### Example 4

Get all lights in an area named "Kitchen" that are off.

![screenshot](./images/get-entities_04.png)

@[code](@examples/node/get-entities/example_04.json)

</DocsOnly>

## References

- [Home Assistant State Objects](https://home-assistant.io/docs/configuration/state_object/)
