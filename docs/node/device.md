# Device

The Device node enables you to create device automations and call device actions within Home Assistant. This node interacts with devices connected to your Home Assistant instance, allowing you to perform tasks such as turning devices on or off, changing settings, or triggering specific device-related actions.

## Configuration

### Type

- Type: `string`
- Values: `trigger | action`

### Device

- Type: `string`

Id of the device

### Trigger

- Type: `object`

Home Assistant object of the trigger

### Action

- Type: `object`

Home Assistant object of the action

### Capabilities

- Type: `object`

The extra fields of the trigger or action. A field without a saved value starts
at the default Home Assistant gives for it.

Each field of an action has a button beside it that picks where its value comes
from:

- `Fixed value`: the value typed in the form
- `msg.`, `flow.`, `global.`: a property of the message or the context
- `env variable`: an environment variable
- `JSONata`: an expression

The node reads the value each time it sends the action, and takes:

| Field    | Value                                                                             |
| -------- | --------------------------------------------------------------------------------- |
| number   | a number, or a string holding one                                                 |
| text     | a string, number or boolean                                                       |
| boolean  | `true`/`false`, `yes`/`no`, `on`/`off`, `enable`/`disable`, `0`/`1`               |
| select   | an option's value; an array of them for a field that takes several                |
| duration | seconds, or an object of `days`, `hours`, `minutes`, `seconds` and `milliseconds` |

When the value can't be read (nothing there, or the wrong kind) the node reports
an error and doesn't send the action.

<!-- @include: @snippets/node/expose-as.md -->

## Outputs

Value types:

- `config`: config properties of the node
- `device id`: device id that triggered the node
- `event data`: event data received from Home Assistant
- `sent data`: data sent to Home Assistant
