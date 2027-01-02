# Get Entities

The Get Entities node retrieves entities based on specific search criteria, with three different output options. This node is useful for filtering and finding entities that match certain conditions, such as all lights that are currently on, or sensors reporting a specific range of values.

## Configuration

### Search Criteria

All specified criteria must be met for an entity to be considered valid.

Rules that test the entity's state or another property of its state object compare values the way [conditions](/node/current-state.md#conditions) do, so a rule and a condition with the same operator and value give the same result. This includes rules sent in `msg.payload.rules`. `in group` and JSONata rules, and the device, area and floor rules, work as before. For label rules, see the note below.

An area, floor, or area-label rule uses the entity's own area when it has one. Otherwise it uses the device's area. A child device with no area of its own counts as being in its parent's area.

::: tip Upgrading from 0.x
Some rules behave differently:

- The greater than and less than operators only compare numbers. Text always fails.
  - This includes dates and times, such as `last_changed`, which Home Assistant sends as text. A rule such as `last_changed` `<` `msg.cutoff` used to compare them as text and now finds nothing. Use a JSONata rule instead, for example `$toMillis($entity().last_changed) < $millis() - 86400000` for entities that haven't changed in the last 24 hours.
- `is` and `is not` with a `msg`, `flow`, `global` or JSONata number compare as numbers, so `5` matches the state `"5"`.
- A label rule with `is not` or `does not include` now matches only when none of the entity's labels, its device's or its area's match, so it also finds entities without labels. Before, one other label was enough.
- `starts with` on a property that isn't text, such as a number attribute, compares it as text instead of reporting an error.
- `in` with a value that isn't set finds nothing, and `not in` finds every entity that has the property, instead of reporting an error.
- An empty regex matches nothing instead of everything.

:::

### Property

Autocomplete is available for all properties currently set on loaded entities.

## Inputs

### Payload

- **Type**: `Object`

Override the configuration values by passing in a property with a valid value.

- `conditions` (object or array): finds the entities that pass it, and is used instead of the node's rules and `rules`. Takes the same forms and format as [wait until's `payload.conditions`](/node/wait-until.md#payload-conditions), where `trigger_entity` means the entity being tested. That condition can also use the `in_group` operator, with the entity ID of a group as its value. A group stops being evaluated once its result is known.
  - It can also hold `device`, `area`, `floor` and `label` conditions, which test the device, area, floor or labels of the entity being tested the way the rules of the same kind do. Each has a `property`, an `operator` (`is`, `is_not`, `contains`, `does_not_contain`, `in`, `not_in`, `starts_with`, `is_null`, `is_not_null`) and one value in `values`, such as `{ "condition": "area", "property": "name", "operator": "is", "values": [{ "value": "Kitchen", "valueType": "str" }] }`. The properties are the ones those rules offer.
- `rules` (array): deprecated, and **will be removed in 2.0**. Use `conditions`. Rules still find the same entities, and the node logs a warning and is listed with the Home Assistant issues. Ignored when `conditions` is sent.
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
  "rules": [
    {
      "condition": "state_object",
      "property": "attributes.device_class",
      "logic": "is",
      "value": "battery",
      "valueType": "str"
    },
    {
      "condition": "floor_registry",
      "property": "name",
      "logic": "is",
      "value": "First floor",
      "valueType": "str"
    },
    {
      "condition": "label_registry",
      "property": "name",
      "logic": "is_not",
      "value": "not replaceable",
      "valueType": "str"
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
