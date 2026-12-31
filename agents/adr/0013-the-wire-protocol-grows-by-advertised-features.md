# The wire protocol grows by advertised features

This package and the custom integration release separately, and users upgrade either one first. Any package release works with any integration release above the current minimums. A feature the other side lacks is unavailable and nothing else changes, so a protocol change raises no minimum.

Each side lists what it supports in `nodered/info`, rather than the other side comparing versions. A version needs a number that is only known once released, a beta can compare as older than its release, and a version such as `dev` compares with nothing. `nodered/info` sends `contrib_version` and `features` and replies with `version` and `features`; the integration's `loaded` event carries `features` too. An integration without the command answers `unknown_command`, and Node-RED treats it as listing nothing. `nodered/version` keeps returning a plain string.

A feature is a flat name for one capability, such as `values` or an entity platform. The integration lists it only if this Home Assistant can run it, so one check covers both.

- A released key is never renamed, retyped or removed. A replacement is sent beside it, or only to a side that lists it.
- A new root key, key in `values`, command or component is sent only to an integration that lists its feature.
- A new event type is sent only to a package that lists it.
- An addition inside `config` or `device_info` needs a feature unless it's harmless to ignore, as old integrations ignore unknown keys there.
- A receiver ignores keys and event types it doesn't know. The exception is commands to the integration, which rejects unknown keys and components. A remove of an unknown component still succeeds, as there is nothing of it to remove.

Accepting unknown keys in the integration was rejected. With features it isn't needed, and it would turn a loud failure into data silently dropped.
