# Issue tracker: GitHub, with local markdown for large builds

Issues and specs for this repo live as GitHub issues by default. Use the `gh` CLI for all operations.

**Exception: large builds use local markdown.** When the user asks for a local build (for example "do this locally", "use .scratch", or a multi-ticket spec they don't want on GitHub), follow **Local markdown mode** at the end of this file for that feature instead of `gh`. Don't switch modes partway through a feature without asking. Create GitHub issues only in GitHub mode or when explicitly asked.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use a heredoc for multi-line bodies.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Make an issue a sub-issue of a parent**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>` afterwards (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>` (database id, as in **Blocking** below). Without sub-issues, put `Part of #<parent>` at the top of the child body.
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close**: `gh issue close <number> --comment "..."`
- **New issues are labelled automatically**: `.github/workflows/add-to-project.yml` adds `triage` to every new issue and puts it on the project board in Triage. Removing `triage` moves it to Todo, so don't re-add it after triage is done.

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `gh pr` equivalents:

- **Read a PR**: `gh pr view <number> --comments` and `gh pr diff <number>` for the diff.
- **List external PRs for triage**: `gh api --paginate 'repos/{owner}/{repo}/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`.
- **Comment / label / close**: `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

In GitHub mode, create a GitHub issue. In local mode, write the file as described in **Local markdown mode**.

## When a skill says "fetch the relevant ticket"

In GitHub mode, read it as in **Read an issue** above. In local mode, read the ticket file.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (see **Make an issue a sub-issue of a parent**). Where sub-issues aren't enabled, add the child to a task list in the map body and put `Part of #<map>` at the top of the child body. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: GitHub's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric **database id** (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`, _not_ the `#number` or `node_id`). GitHub reports `issue_dependencies_summary.blocked_by` (open blockers only, the live gate). Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Frontier query**: list the map's open children (`gh issue list --state open`, scoped to the map's sub-issues / task list), drop any with an open blocker (`issue_dependencies_summary.blocked_by > 0`, or an open issue in the `Blocked by` line) or an assignee; first in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a context pointer (gist + link) to the map's Decisions-so-far.

## Local markdown mode

Use this mode for a feature only when the user asks for it (see the top of this file). Everything lives under `.scratch/<feature>/`, which is gitignored. `<feature>` is a short kebab-case slug.

- **Spec**: `.scratch/<feature>/spec.md`.
- **Tickets**: `.scratch/<feature>/issues/NN-<slug>.md`, numbered sequentially (`01`, `02`, ...) in the order they should be worked.
- **Status**: a `Status:` line near the top of each ticket: `open`, `claimed`, or `resolved`. Labels from `triage-labels.md` go on a `Labels:` line under it.
- **Comments / answers**: append to a `## Comments` section in the ticket. A resolved ticket gets an `## Answer` section.
- **Parent / sub-issue**: put `Part of: <feature>/spec.md` (or the parent ticket's file name) at the top of the child.
- **Blocking**: a `Blocked by: 01, 03` line at the top of the ticket. A ticket is unblocked when every listed ticket is `resolved`.
- **Wayfinding**: the map is `.scratch/<feature>/map.md` (Notes / Decisions-so-far / Fog). Its children are the ticket files. Type goes on a `Type:` line (`research`/`prototype`/`grilling`/`task`). **Frontier**: the lowest-numbered `open` ticket whose blockers are all resolved. **Claim**: set `Status: claimed`. **Resolve**: add `## Answer`, set `Status: resolved`, then add a one-line pointer to the map's Decisions-so-far.
- **Promoting to GitHub**: if the user wants a local ticket on GitHub later, create it with `gh` as above and add an `Issue: #<n>` line to the file.
