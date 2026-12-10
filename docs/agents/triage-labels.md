# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker   | Meaning                                  |
| -------------------------- | ---------------------- | ---------------------------------------- |
| `needs-triage`             | `triage`               | Maintainer needs to evaluate this issue  |
| `needs-info`               | `waiting-for-response` | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`      | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`      | Requires human implementation            |
| `wontfix`                  | `wontfix`              | Will not be actioned                     |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this table.

Workflows tied to these labels:

- `triage` is added to every new issue by `.github/workflows/add-to-project.yml`; adding or removing it moves the issue between Triage and Todo on the project board.
- `waiting-for-response` is removed by `.github/workflows/remove-waiting-for-response.yml` when the issue author comments.
