# Breaking an alpha or beta node is not a major release

From 1.0.0, a breaking change to a node marked alpha or beta is still called breaking, but doesn't raise the major version. This is about how a node is marked in the editor, not about pre-release versions of the package. The user-facing rule is in [Supported Versions](../../docs/getting-started.md#supported-versions).

Such a node is still being designed. A major release for each change to it would stop major meaning "check your flows" for the stable nodes, and holding changes back would freeze the design early.

release-please raises the major version for any `!` or `BREAKING CHANGE` footer and can't exempt a scope, so these commits carry neither and say "breaking" in the subject. The release notes therefore list them under Features or Bug Fixes, not under Breaking Changes. Overriding the version with a `Release-As` footer would keep that heading, but someone would have to pick the number by hand each time.
