# Home Assistant WebSocket nodes for Node-RED

Node-RED nodes that react to and act on a Home Assistant instance. These terms describe what the nodes do, as their users see it, and how the documentation site presents them.

## Conditions

**Condition**:
A test that passes or fails for an event: a leaf that applies an operator to one property of an entity, or a JSONata expression. A disabled condition is skipped as if it weren't there. A condition whose entity or property is missing fails.
_Avoid_: constraint, comparator, if-state

**Condition group**:
A condition made of other conditions, combined by `and` (all pass), `or` (any passes) or `not` (none pass). A node's conditions always start from one root group. A group with no enabled conditions is skipped, and a skipped root group passes.
_Avoid_: logical condition, condition block

**Operator**:
The comparison a condition applies between an actual value and its values, such as `is`, `gt`, `in` or `regex`.
_Avoid_: logic, comparator type, comparison

**Triggering entity**:
The entity whose state change started the current event. A condition can test its current or its previous state.
_Avoid_: this entity, trigger entity

**Cast**:
The type a condition converts its actual value to before comparing: string, number, boolean or HA boolean. Each condition has its own.
_Avoid_: state type

**Pass output / Fail output**:
The two outputs of a node with conditions: an event goes to the pass output when the root condition group passes, and to the fail output when it fails.
_Avoid_: if-state true/false output, allowed/blocked

**HA boolean**:
A state that counts as "true" because it is in the server's configured list (by default `y`, `yes`, `true`, `on`, `home`, `open`).
_Avoid_: habool

**Legacy node**:
A node that is feature complete and gets bug fixes only, because a newer node covers what it does. It stays available and won't be removed.
_Avoid_: deprecated, obsolete

**Retired node**:
A node type that no longer does anything: a stub that only reports an error until 1.0, then not registered. A flow upgrade converts it to a current node.
_Avoid_: legacy node, deprecated, removed node

## Upgrading flows

**Migration**:
One versioned step that brings a single node's stored config from one schema version to the next. A node's migrations run in order until it reaches its current version.
_Avoid_: schema update, upgrade (for a single step)

**Conversion**:
An upgrade that a migration can't express because it changes more than one node's config: replacing a node with a different node type, or adding a new node (such as an entity config) beside it.
_Avoid_: transform, entity migration

**Flow upgrade**:
Bringing every Home Assistant node in a flow to its current schema by applying all pending migrations and conversions.
_Avoid_: scrub (the Scrubber can run a flow upgrade, but scrubbing is removing server references and location data)

## Documentation

**Example flow**:
A Node-RED flow export kept as a JSON file under `examples/` and embedded in a docs page. It is the single source for both the copyable JSON and the picture of the flow.
_Avoid_: Snippet, sample, export

**Historical example**:
An example flow kept on purpose at an old version, to document an earlier release. Never migrated.
_Avoid_: Legacy example, old flow

**Flow render**:
A drawing of an example flow generated from its JSON when the page loads, used instead of a canvas screenshot.
_Avoid_: Flow preview, flow image

**Docs screenshot**:
An image of the real Node-RED editor (for example an edit dialog) captured automatically from an example flow, in a light and a dark variant.
_Avoid_: Capture, snapshot
