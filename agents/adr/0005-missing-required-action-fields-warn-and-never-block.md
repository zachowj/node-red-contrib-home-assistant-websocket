# A missing required action field warns and never blocks the call

When Home Assistant describes an action, the action node checks the merged call (action fields, data, context, `msg.payload.data`, targets) for required fields. A missing one makes the node warn, once per action and field, and the call is still sent. Home Assistant is the authority and answers with its own error.

## Why

- **The description can be wrong or stale.** The node reads it from a cached copy. An action can accept a field in another form (`play_media` takes `media`, or `media_content_id` and `media_content_type`) that the description doesn't show.
- **The warning still helps.** It points at the likely cause before Home Assistant's error does.
- **Once per action and field** keeps a flow that fires often from flooding the log, without hiding the same field of another action.

## Considered options

- **Throw an input error and skip the call:** rejected. A wrong or stale description would block a call Home Assistant accepts.

## Consequences

- The merge and the check live in `buildActionCall` (`src/nodes/action/`), which only reports `missingRequired`. The controller owns the warning and its dedupe set.
