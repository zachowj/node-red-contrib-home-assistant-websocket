// Checks a commit message the way release-please reads it (husky's commit-msg
// hook). release-please leaves a commit it can't parse out of the changelog and
// the version bump, and drops a breaking change whose footer it doesn't see.
import { parser } from '@conventional-commits/parser';
import { readFileSync } from 'fs';

// The types match the PR title check
const HEADER =
    /^(feat|feature|fix|perf|revert|docs|style|refactor|test|build|ci|chore)(\([^()]+\))?!?: \S/;
// Commits that are squashed or reworded before they reach main
const TEMPORARY = /^((fixup|squash|amend)! |wip\b|Merge |Revert ")/i;
const BREAKING = /^BREAKING[ -]CHANGE/gm;

function findProblem(message) {
    if (!message || TEMPORARY.test(message)) return;
    if (!HEADER.test(message)) {
        return 'The first line is not a Conventional Commit, such as "fix(scope): short description".';
    }

    let tree;
    try {
        tree = parser(message);
    } catch (error) {
        return `release-please can't parse it: ${error.message}`;
    }

    // The parser puts a breaking change followed by other footers in the body,
    // which release-please reads too
    const written = message.match(BREAKING)?.length ?? 0;
    const read = tree.children
        .flatMap(({ children = [] }) => [
            ...children,
            ...children.flatMap((child) => child.children ?? []),
        ])
        .filter(
            ({ type, value }) => type === 'breaking-change' && value !== '!',
        );
    if (read.length < written) {
        return 'release-please doesn\'t see the breaking change. Write "BREAKING CHANGE: description" on a line of its own, with the colon.';
    }
}

const message = readFileSync(process.argv[2], 'utf8')
    // What git removes from a message written in the editor
    .replace(/^# -+ >8 -+\n[\s\S]*/m, '')
    .replace(/^#.*\n?/gm, '')
    .trim();
const problem = findProblem(message);

if (problem) {
    console.error(`Commit message: ${problem}`);
    process.exit(1);
}
