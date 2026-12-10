// Builds the weekly report for the project board and writes it to a pinned issue.
// Run from .github/workflows/project-board-report.yml.

const DAY = 24 * 60 * 60 * 1000;

const ITEMS_QUERY = `
  query ($owner: String!, $number: Int!, $cursor: String) {
    user(login: $owner) {
      projectV2(number: $number) {
        url
        items(first: 100, after: $cursor) {
          pageInfo { hasNextPage endCursor }
          nodes {
            id
            type
            isArchived
            updatedAt
            fieldValues(first: 30) {
              nodes {
                ... on ProjectV2ItemFieldSingleSelectValue {
                  name
                  field { ... on ProjectV2FieldCommon { name } }
                }
              }
            }
            content {
              ... on DraftIssue { title }
              ... on Issue { id title number url state repository { nameWithOwner } }
              ... on PullRequest { id title number url state repository { nameWithOwner } }
            }
          }
        }
      }
    }
  }`;

async function getProjectItems(github, owner, number) {
    const items = [];
    let url;
    let cursor = null;
    do {
        const { user } = await github.graphql(ITEMS_QUERY, {
            owner,
            number,
            cursor,
        });
        const page = user.projectV2.items;
        url = user.projectV2.url;
        for (const node of page.nodes) {
            if (node.isArchived) continue;
            const fields = {};
            for (const value of node.fieldValues.nodes) {
                if (value && value.field) fields[value.field.name] = value.name;
            }
            items.push({ ...node, fields });
        }
        cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
    } while (cursor);
    return { url, items };
}

function label(item) {
    const c = item.content || {};
    if (item.type === 'DRAFT_ISSUE') return `${c.title} _(draft)_`;
    const repo = c.repository ? c.repository.nameWithOwner.split('/')[1] : '';
    return `[${repo}#${c.number}](${c.url}) ${c.title}`;
}

function list(items, extra = () => '') {
    if (!items.length) return '_None_\n';
    return items.map((i) => `- ${label(i)}${extra(i)}`).join('\n') + '\n';
}

function daysAgo(date, now) {
    return Math.floor((now - new Date(date).getTime()) / DAY);
}

module.exports = async function run({ github, context, core }) {
    const env = process.env;
    const now = Date.now();
    const staleDays = Number(env.STALE_DAYS || 60);
    const { url, items } = await getProjectItems(
        github,
        env.PROJECT_OWNER,
        Number(env.PROJECT_NUMBER),
    );

    const status = (i) => i.fields.Status || 'No status';
    const isDone = (i) => status(i) === 'Done';
    const active = items.filter((i) => !isDone(i));

    // Counts per status, in board order where possible.
    const counts = {};
    for (const i of items) counts[status(i)] = (counts[status(i)] || 0) + 1;

    const updatedThisWeek = items
        .filter((i) => now - new Date(i.updatedAt).getTime() < 7 * DAY)
        .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    const stale = active
        .filter((i) => daysAgo(i.updatedAt, now) >= staleDays)
        .sort((a, b) => new Date(a.updatedAt) - new Date(b.updatedAt));
    const missing = active
        .map((i) => ({
            i,
            gaps: ['Node', 'Component', 'Project'].filter((f) => !i.fields[f]),
        }))
        .filter((x) => x.gaps.length);
    const closedNotDone = items.filter(
        (i) =>
            i.content &&
            ['CLOSED', 'MERGED'].includes(i.content.state) &&
            !isDone(i),
    );
    const byStatus = (name) => items.filter((i) => status(i) === name);

    // Open issues in the tracked repositories that are not on the board.
    const onBoard = new Set(
        items.map((i) => i.content && i.content.id).filter(Boolean),
    );
    const notOnBoard = [];
    for (const full of (env.REPOSITORIES || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)) {
        const [owner, repo] = full.split('/');
        try {
            const issues = await github.paginate(
                github.rest.issues.listForRepo,
                {
                    owner,
                    repo,
                    state: 'open',
                    per_page: 100,
                },
            );
            for (const issue of issues) {
                if (issue.pull_request || onBoard.has(issue.node_id)) continue;
                notOnBoard.push(
                    `- [${repo}#${issue.number}](${issue.html_url}) ${issue.title}`,
                );
            }
        } catch (error) {
            core.warning(`Could not list issues for ${full}: ${error.message}`);
            notOnBoard.push(`- ⚠️ Could not read ${full}: ${error.message}`);
        }
    }

    const today = new Date(now).toISOString().slice(0, 10);
    const body = [
        `_Generated ${today} by the [weekly board report](${context.serverUrl}/${context.repo.owner}/${context.repo.repo}/actions/workflows/project-board-report.yml). This issue is rewritten every Monday._`,
        '',
        `**[Project board](${url})**: ${items.length} items. ` +
            Object.entries(counts)
                .map(([k, v]) => `${k} ${v}`)
                .join(' · '),
        '',
        `### Changed in the last 7 days (${updatedThisWeek.length})`,
        list(updatedThisWeek, (i) => ` → **${status(i)}**`),
        `### Bugs (${byStatus('Bugs').length})`,
        list(byStatus('Bugs')),
        `### Waiting for release: Next Release (${byStatus('Next Release').length})`,
        list(byStatus('Next Release')),
        `### In progress (${byStatus('In Progress').length})`,
        list(byStatus('In Progress')),
        `### Closed but not in Done (${closedNotDone.length})`,
        list(closedNotDone, (i) => ` (${status(i)})`),
        `### Open issues not on the board (${notOnBoard.length})`,
        notOnBoard.length ? notOnBoard.join('\n') + '\n' : '_None_\n',
        `### Missing Node, Component or Project (${missing.length})`,
        missing.length
            ? missing
                  .map((x) => `- ${label(x.i)}: missing ${x.gaps.join(', ')}`)
                  .join('\n') + '\n'
            : '_None_\n',
        `<details><summary>Stale: not updated in ${staleDays}+ days (${stale.length})</summary>`,
        '',
        list(
            stale,
            (i) => ` (${status(i)}, ${daysAgo(i.updatedAt, now)} days)`,
        ),
        '</details>',
    ].join('\n');

    await core.summary.addRaw(body).write();

    const { owner, repo } = context.repo;
    const title = env.REPORT_TITLE;
    const existing = (
        await github.paginate(github.rest.issues.listForRepo, {
            owner,
            repo,
            state: 'open',
            creator: env.PROJECT_OWNER,
            per_page: 100,
        })
    ).find((i) => i.title === title && !i.pull_request);

    let issue;
    if (existing) {
        ({ data: issue } = await github.rest.issues.update({
            owner,
            repo,
            issue_number: existing.number,
            body,
        }));
    } else {
        ({ data: issue } = await github.rest.issues.create({
            owner,
            repo,
            title,
            body,
        }));
        try {
            await github.graphql(
                `mutation ($id: ID!) { pinIssue(input: { issueId: $id }) { issue { id } } }`,
                {
                    id: issue.node_id,
                },
            );
        } catch (error) {
            core.warning(`Could not pin the report issue: ${error.message}`);
        }
    }
    core.info(`Report written to ${issue.html_url}`);
};
