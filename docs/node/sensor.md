::: warning
_Needs [Custom Integration](https://github.com/zachowj/hass-node-red) installed
in Home Assistant for this node to function_
:::

# Sensor

The Sensor node creates a sensor entity within Home Assistant that is controlled from Node-RED. Sensors are entities that report data from various sources, such as temperature, humidity, or motion detection. This node allows you to create and manage such sensors directly from your Node-RED flows.

## Configuration

### Mode <Badge text="required"/>

- Type: `listen | get | set`
- Default: `set`

- `set`: give the sensor a new state, attributes or availability.
- `get`: output the state and attributes last set, then pass the message on.
- `listen`: the node has no input. It sends a message each time a set node with the same entity config sets the state or attributes, changed or not. Setting only Available sends nothing, and so does a set that Home Assistant rejects. The message has the whole stored value, so an attribute-only set still includes the state.

Node-RED keeps its own copy of the last state and attributes set for each entity config, whether or not Resend is on. Get reads that copy, so nodes that share an entity config see the same value, and Get works while Home Assistant is disconnected or the integration isn't loaded. Before anything is set, Get outputs no state or attributes.

State, Available, Attributes, Input Override and Inputs below apply to set mode.

#### Set while offline

A set node doesn't need Home Assistant. It is offline while Home Assistant is disconnected, or the custom integration isn't loaded or installed. A set then:

- saves the value in Node-RED's copy, so Get returns it and Listen nodes get it
- passes the message on without an error or a wait, with the same `sent data` as if it had been sent
- shows the status `saved, not sent`

Invalid input, such as a state that isn't a finite number or an Available that isn't a boolean, is still an error and isn't saved.

With Resend on, the saved state, attributes and Available are sent once it is back online, even if Node-RED restarted in between. With Resend off nothing is sent, and Home Assistant stays out of date until the next set while connected.

The custom integration's version isn't known while offline, so Available is accepted. If the integration turns out to be too old for it, only Available is left out. A warning is logged if that loses a saved `false`.

### Expose as

- Type: `switch entity config`

Listen mode only. Adds a switch to Home Assistant that turns the node on and off.

### State <Badge text="required"/>

- Type: `string | number | boolean`

The state the entity should be updated to

To set the Home Assistant state to `Unknown`, send a state with a js expression `null`.

### Available

- Type: `boolean`
- Default: `true`

Whether the Home Assistant entity is available. By default, every update sends available as true. On creation, or after a Home Assistant restart without Resend, the entity starts unavailable until availability is set again.

If availability comes from a message, flow, global, or expression, and that value is missing, it is not sent and Home Assistant leaves availability unchanged. In that case, set availability again after a Home Assistant or Node-RED restart or the entity will remain unavailable.

### Attributes

- Type: `Object`

Key/Value pair of attributes to update. The key should be a string and the value can be a [string | number | boolean | object]

### Input Override

- Type: `string`
- Values: `allow | merge | block`
- Default: `block` for new nodes. Nodes added before this default keep their saved value.

Controls whether an incoming message can replace the values set in the node.

- `allow`: `msg.payload.state` and `available` replace the values set in the node, and `msg.payload.attributes` replaces all the attributes set in the node, even when none are set.
- `merge`: `msg.payload.state` and `available` replace the values set in the node, and `msg.payload.attributes` is merged with the attributes set in the node. The message wins when both have the same key.
- `block`: these message properties are ignored, and only the node's configuration is used. A field set to read from a message, such as a State of `msg.payload`, still does.

::: warning
With `allow` or `merge`, anything left in `msg.payload.attributes` by an earlier node becomes attributes of this entity. For example, a message that still holds another entity's data copies that entity's attributes.
:::

### Resend state, attributes, and available

- Type: `boolean`

When creating the entity in Home Assistant this will also send the last updated state, attributes, and available value the node sent to Home Assistant

This includes values set while [offline](#set-while-offline). If Home Assistant rejects a saved state, the sensor is registered without it and a warning is logged.

## Partial updates

State, available, and the attribute map are updated independently. Home Assistant keeps the last value for anything omitted.

For example, with Input Override set to `allow` or `merge`, you can send a new state without changing attributes, flip availability without a state, or update the attribute map alone. A message that resolves nothing for all three parts is ignored (no update is sent).

## Outputs

Value types in get and listen mode:

- `value`: the state last set
- `attributes`: the attributes last set
- `previous value`: the state before a change. Empty in get mode.
- `config`: The config properties of the node

Value types in set mode:

- `sent data`: the data sent to Home Assistant
- `config`: The config properties of the node

## Inputs

In get mode, any message gets the value and its properties aren't read.

properties of `msg.payload`

Input Override must be `allow` or `merge` for these properties to be read. It can't be `block`.

A `state` or `available` sent in the message is used as is: `stateType` and `availableType` are ignored alongside it. To send a number or boolean, send it as one.

### state

- Type: `string | number | boolean`

The state the entity should be updated to

### available

- Type: `boolean`

Optional. Sets entity availability for this update. Omit to leave availability unchanged.

### attributes

- Type: `Object`

Key/Value pair of attributes to update. The key should be a string and the value can be a `[string | number | boolean | object]`
