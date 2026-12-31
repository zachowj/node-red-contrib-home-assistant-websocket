# Trigger: state

::: tip Legacy node
This node is legacy: it is feature complete and only gets bug fixes, but it stays available and won't be removed. Use [Events: state](./events-state.md) for new flows. **Create Events: state copy** in the editor makes one from this node; see [rebuilding a Trigger: state node as an Events: state node](../guides/trigger-state-to-events-state.md).
:::

The Trigger: State node functions similarly to the State Changed Node but provides advanced functionality for common automation use cases. This node allows for more complex conditions and actions based on entity state changes, making it a powerful tool for creating detailed and nuanced automations.

## Configuration

### Entity <Badge text="required"/>

- Type: `string`

  The entity ID is used to listen for state changes. This can be a entity ID, regex, or a substring. If a regex or substring is used, the node will listen for all entities that match.

Example:

- `light.kitchen` (entity) listens for state changes of the `light.kitchen` entity
- `^light.*` (regex) listens for state changes of all entities that start with `light.`
- `light` (substring) listens for state changes of all entities that contain `light` in the entity ID

Spaces around an entity ID, blank entries, and repeated entries are ignored. At least one entry has to be left, or the node reports an error and doesn't start.

An invalid regex is reported as an error when the flow is deployed, and the node listens for the other entries. Its status shows an error instead of connected or running, until it has something else to show. If there are no other entries, the node doesn't start.

### State Type

- Type: `string`
- Values: `string|number|boolean`
- Default: `string`

Convert the state of the entity to the selected type. Boolean will be converted to true based on if the string is equal by default to (`y|yes|true|on|home|open`).

### Conditions

This node has two default outputs "allowed" and "blocked". If all the
conditions are true the default message will be sent to the "allowed" output
otherwise, it will be sent to the "blocked" output.

**See Also:**

- [Conditionals](/guides/conditionals.md)

#### Home Assistant State Boolean

In this node, [Home Assistant State Boolean](/guides/conditionals.md#home-assistant-state-boolean) only works with `in` and `not in`.

With [State Type](#state-type) set to Boolean the state is converted to `true` or `false` before it's compared, so compare it with `is` or `is not` and the boolean value `true` or `false` instead.

Saved conditions and custom outputs are migrated automatically: those that used `is` or `is not` with this type, and with State Type set to Boolean, those that used `in` or `not in` as well. Rows that can't be migrated are listed with the Home Assistant issues.

### Custom Outputs

All the above conditions need to be true for any custom outputs to be sent,
having zero conditions is a valid option. Each custom output can send the
default message or a custom message. Also, each one can have its constraint
on whether or not to be sent.

### Output on connect

- Type: `boolean`

Output the current state of each entity once on startup/deployment. Entities that don't exist are skipped. If the node lists only entity IDs, the messages are sent in the order of the list.

### Enable input

- Type: `boolean`

Enable the input to be used to send a message to the node.

### Output debug information

- Type: `boolean`

Output debug information to the debug tab.

<!-- @include: @snippets/node/expose-as.md -->

## Input

Input is disabled by default. It can be enabled using the `Enable Input` option. Input can be used to [enable/disable](#enable-disable) the node or for [testing](#testing).

### Enable / Disable

- Type: `string`

If the incoming payload or message is a string and equal to `enable` or `disable` then set the node accordingly.
Saves over restarts.

## Output

### topic

- Type: `string`

The entity_id that triggered the node

### payload

- Type: `string`

The state as sent by home assistant

### data

- Type: `object`

The original home assistant event containing `entity_id` `new_state` and `old_state` properties

## Testing

To test automation without having to manually change the state in home assistant send an input `payload` as an object which contains `entity_id`, `new_state`, and `old_state` properties. This will trigger the node as if the event came from Home Assistant. The message is ignored if the node doesn't listen for the entity in `entity_id`.

```json
{
  "entity_id": "test_entity",
  "old_state": {
    "state": "on"
  },
  "new_state": {
    "state": "off"
  }
}
```

## References

- [HA State Object](https://home-assistant.io/docs/configuration/state_object)
