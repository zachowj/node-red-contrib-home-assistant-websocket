# Fixed values of action fields keep their real type

The action node stores a fixed value of an action field in the type it is sent as (number, boolean, array, object or string), as `{ type: 'value', value }`. It doesn't follow Node-RED's habit of storing a string with a `num`, `bool` or `json` type, so the runtime sends a fixed value as it is and needs no selector schema to convert it, also when Home Assistant is unreachable or the action has changed.

Stored flows depend on this shape, so changing it needs a migration. Values from `msg`, `flow`, `global`, `env` and `jsonata` are not covered.

## Considered options

- **Strings converted by selector at runtime:** rejected. The runtime would have to know every selector, and a flow would behave differently if the schema changed.
