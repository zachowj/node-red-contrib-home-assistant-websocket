# Contributing

For a new feature or a larger change, please discuss it first in [GitHub Discussions](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/discussions/categories/feature-request). Bug fixes and small improvements can go straight to a pull request.

## Issues and feature requests

You've found a bug in the source code, a mistake in the documentation or maybe you'd like a new feature? Take a look at [GitHub Discussions](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/discussions) to see if it's already being discussed. You can help us by [submitting an issue on GitHub](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/issues). Before you create an issue, make sure to search the issue archive -- your issue may have already been addressed!

Please try to create bug reports that are:

- _Reproducible._ Include steps to reproduce the problem.
- _Specific._ Include as much detail as possible: which version, what environment, etc.
- _Unique._ Do not duplicate existing opened issues.
- _Scoped to a Single Bug._ One bug per report.

**Even better: Submit a pull request with a fix or new feature!**

Before you start work on an issue, check that nobody is assigned to it, then comment `/take` to claim it (see [Issue commands](#issue-commands)). If you stop working on it, say so in a comment so someone else can pick it up.

## Issue commands

Comment one of these on an issue. The command must be the whole comment.

| Command                 | Effect                                              | Who can use it |
| ----------------------- | --------------------------------------------------- | -------------- |
| `/take` or `/assign-me` | Assigns the issue to you, if nobody is assigned yet | Anyone         |
| `/sub #12 #15`          | Adds those issues as sub-issues of this one         | Maintainers    |

## How to submit a Pull Request

1. Search our repository for open or closed
   [Pull Requests](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/pulls)
   that relates to your submission. You don't want to duplicate effort.
2. Fork the project
3. Create your feature branch (`git checkout -b feat/amazing_feature`)
4. Commit your changes (`git commit -m 'feat: add amazing_feature'`)  
   node-red-contrib-home-assistant-websocket uses [conventional commits](https://www.conventionalcommits.org), so please follow the specification in your commit messages.
5. Run `pnpm lint` and `pnpm test`, and update the docs in `docs/` if behaviour or options changed
6. Push to the branch (`git push origin feat/amazing_feature`)
7. [Open a Pull Request](https://github.com/zachowj/node-red-contrib-home-assistant-websocket/compare?expand=1) and fill in the template. Delete the sections that don't apply.

Use conventional commits for the pull request's title too, such as `fix(action): keep the label visible`. The changelog is built from the title when the pull request is squashed, and from the commit messages when it is rebased. Add `!` before the colon for a breaking change, except one to an alpha or beta node (see [Coding standards](CODING_STANDARDS.md#docs-and-commits)). A check on the pull request fails if the title doesn't match, and runs again when you edit it. It also warns about commit messages that don't match.

## Coding standards

Code follows [CODING_STANDARDS.md](CODING_STANDARDS.md).

## Development environment setup

See [Development](https://zachowj.github.io/node-red-contrib-home-assistant-websocket/contributing/development.html).
