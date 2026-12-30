# Multi-property entities send a `values` object

Many Home Assistant entity platforms (climate, light, media player, cover, weather and so on) have several live properties, not one state with attributes. New entity types with more than one live property send them to the custom integration in a `values` object on the `nodered/discovery` and `nodered/entity` messages, keyed by Home Assistant's property names. Each platform validates its own keys. `available` stays at the root. Capabilities and limits are settings and stay in `config`.

In `values`, an omitted key is unchanged and `null` means unknown. Node-RED keeps the merged result to resend. Properties that only make sense together, such as a position, are all sent each time, with `null` for the unused ones, so platforms need no clearing rules of their own.

`entity_sync`, from the custom integration to Node-RED, uses `values` for every entity type, so it has one shape: number, select, text and time send `values.state`. It replaces the released `payload` array, but the integration sends both in the same message: an older Node-RED reads only the array and ignores `values`, so no version or feature check is needed. Node-RED still reads the array from an older integration.

Existing entity types use `values` too, with `state` and `attributes` inside it, so every entity has one shape. `attributes` is nested, as its keys are the user's and would collide with property names, and it is replaced as a whole. `available` stays at the root: it says whether the value can be trusted and isn't part of it. `version` is protocol and stays at the root.

The package sends `values` only to an integration that lists the `values` feature (ADR 0013), and root `state` and `attributes` otherwise. The integration accepts either and rejects a message with both. Keeping only the root keys was the earlier decision, because an older custom integration rejects unknown keys at discovery. Features remove that obstacle. The cost, two shapes on both sides for a long time, is accepted.

An array of `{ type, value }` entries, as `entity_sync` used to send, was rejected too. Each property appears once, so a keyed object says the same thing without checks for duplicate or unknown entries. More root keys were rejected because dozens of properties would share one schema, and names such as `state` and `type` are taken.

`value_change` sends `values` beside its released `value`. The switch's `state_changed` event is unchanged. New entities that take actions get them as one `action` event, with `action` named as in Home Assistant and its arguments in `data`, not `values`: arguments are one-off, while `values` is merged and kept. The rest is designed with the first such entity.
