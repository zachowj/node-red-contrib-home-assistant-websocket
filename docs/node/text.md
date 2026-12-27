::: warning
_Needs [Custom Integration](https://github.com/zachowj/hass-node-red) installed
in Home Assistant for this node to function_
:::

# Text

The Text node creates a text entity within Home Assistant that can be manipulated from Node-RED. Text entities are used to store and display text values, and this node allows you to dynamically update and control these values within your automations.

## Configuration

### Mode <Badge text="required"/>

- Type: 'listen' | 'get' | 'set'

The mode of the node

<!-- @include: @snippets/node/expose-as-listen.md -->

### Text <Badge text="required"/>

- Type: `string`

The string of the entity should be updated to

### Available

- Type: `boolean`
- Default: `true`

Set mode only. Whether the Home Assistant entity is available. Anything other than `true` needs the Node-RED companion 5.1.0 or later.

If availability comes from a message, flow, global, or expression and that value is missing, it isn't sent, and Home Assistant leaves availability unchanged. If the value is missing, only availability is sent and the entity keeps its value. A message where neither resolves is ignored.

## Inputs

properties of `msg.payload`

### Text

- Type: `string`

The string of the text entity should be updated to

### available

- Type: `boolean`

Optional. Sets entity availability for this update. Omit to leave availability unchanged.

## Outputs

Value types:

- `value`: The text string of the entity
- `previous value`: The previous text string of the entity
- `config`: The config properties of the node

## Examples

<InfoPanelOnly>

[link](https://zachowj.github.io/node-red-contrib-home-assistant-websocket/node/text.html#examples)

</InfoPanelOnly>

<DocsOnly>

#### Usage example

![screenshot](./images/text_01.png)

@[code](@examples/node/text/text_usage.json)

</DocsOnly>
