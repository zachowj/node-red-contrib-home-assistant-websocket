# Multi-property entities send a `values` object

Many Home Assistant entity platforms (climate, light, media player, cover, weather and so on) have several live properties, not one state with attributes. New entity types with more than one live property send them to the custom integration in a `values` object on the `nodered/discovery` and `nodered/entity` messages, keyed by Home Assistant's property names. Each platform validates its own keys. `attributes` and `available` stay at the root. Capabilities and limits are settings and stay in `config`.

In `values`, an omitted key is unchanged and `null` means unknown. Node-RED keeps the merged result to resend. Properties that only make sense together, such as a position, are all sent each time, with `null` for the unused ones, so platforms need no clearing rules of their own.

`entity_sync`, from the custom integration to Node-RED, uses `values` for every entity type, so it has one shape: number, select, text and time send `values.state`. It replaces the released `payload` array, but the integration sends both in the same message: an older Node-RED reads only the array and ignores `values`, so no version or feature check is needed. Node-RED still reads the array from an older integration.

On `nodered/discovery` and `nodered/entity`, existing entity types keep the root `state` key. Converting them was rejected: the two repositories release separately, so both formats would be needed for a long time, and an older custom integration rejects unknown keys at discovery.

An array of `{ type, value }` entries, as `entity_sync` used to send, was rejected too. Each property appears once, so a keyed object says the same thing without checks for duplicate or unknown entries. More root keys were rejected because dozens of properties would share one schema, and names such as `state` and `type` are taken.

The format of commands from Home Assistant to Node-RED is not decided. It will be designed with the first entity that takes commands. `value_change`, which sends `value` at the root, is settled then too and stays as it is until then.
