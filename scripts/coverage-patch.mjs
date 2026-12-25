// `pnpm coverage:patch [base]`: runs both coverage suites as CI does and lists
// the changed lines Codecov would report as missed or partial. `base` defaults
// to origin/main; uncommitted and untracked files count as changed.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGE_DIR = 'packages/editor-components';

/** The `ignore` globs of codecov.yml, as regular expressions. */
export function ignorePatterns(codecovYml) {
    const block = /^ignore:\n((?:[ \t]+-.*\n?)+)/m.exec(codecovYml)?.[1] ?? '';
    return [...block.matchAll(/-\s*["']?([^"'\s]+)/g)].map(([, glob]) => {
        const source = glob
            .split(/(\*\*|\*)/)
            .map((part) => {
                if (part === '**') return '.*';
                if (part === '*') return '[^/]*';
                return part.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
            })
            .join('');
        return new RegExp(`^${source}$`);
    });
}

/** The added and changed line numbers per file of a `git diff -U0`. */
export function changedLines(diff) {
    const files = new Map();
    let lines;
    for (const row of diff.split('\n')) {
        const file = /^\+\+\+ b\/(.*)$/.exec(row);
        if (file) {
            lines = new Set();
            files.set(file[1], lines);
            continue;
        }
        const hunk = /^@@ \S+ \+(\d+)(?:,(\d+))? @@/.exec(row);
        if (!hunk) continue;
        const start = Number(hunk[1]);
        const count = Number(hunk[2] ?? 1);
        for (let i = 0; i < count; i++) lines.add(start + i);
    }
    return files;
}

// best first
const STATUS = ['covered', 'partial', 'missed'];

/**
 * The status of every executable line in an lcov report, keyed by file.
 * `prefix` turns the report's paths into repository paths.
 */
export function lineStatuses(lcov, prefix = '') {
    const files = new Map();
    let file;
    let hits;
    let branches;
    for (const row of lcov.split('\n')) {
        const [key, value = ''] = row.split(/:(.*)/);
        if (key === 'SF') {
            file = path.posix.join(prefix, value.trim());
            hits = new Map();
            branches = new Map();
        } else if (key === 'DA') {
            const [line, count] = value.split(',').map(Number);
            hits.set(line, count);
        } else if (key === 'BRDA') {
            const [line, , , taken] = value.split(',');
            const [run, total] = branches.get(Number(line)) ?? [0, 0];
            branches.set(Number(line), [run + (Number(taken) > 0), total + 1]);
        } else if (row === 'end_of_record') {
            const statuses = new Map();
            for (const line of new Set([...hits.keys(), ...branches.keys()])) {
                const [run, total] = branches.get(line) ?? [0, 0];
                let status = 'covered';
                if (hits.get(line) === 0) status = 'missed';
                else if (run < total) status = 'partial';
                statuses.set(line, status);
            }
            files.set(file, statuses);
        }
    }
    return files;
}

/**
 * The changed lines no report covers. Like Codecov, a line takes its best
 * status across the reports.
 */
export function uncovered(changed, reports, ignored = []) {
    const out = [];
    for (const [file, lines] of changed) {
        if (ignored.some((pattern) => pattern.test(file))) continue;
        for (const line of [...lines].sort((a, b) => a - b)) {
            const found = reports
                .map((report) => report.get(file)?.get(line))
                .filter(Boolean)
                .sort((a, b) => STATUS.indexOf(a) - STATUS.indexOf(b));
            if (found.length && found[0] !== 'covered') {
                out.push({ file, line, status: found[0] });
            }
        }
    }
    return out;
}

function main(base = 'origin/main') {
    const root = fileURLToPath(new URL('..', import.meta.url));
    const git = (...args) =>
        execFileSync('git', args, {
            cwd: root,
            encoding: 'utf8',
            maxBuffer: 256 * 1024 * 1024,
        });
    // fails on an unknown base before the slow part
    const from = git('merge-base', base, 'HEAD').trim();

    const suites = [
        { prefix: '', args: [] },
        {
            prefix: PACKAGE_DIR,
            args: ['--project', 'unit', '--project', 'e2e'],
            env: { BROWSERS: 'chromium' },
        },
    ];
    const reports = [];
    for (const { prefix, args, env } of suites) {
        const cwd = path.join(root, prefix);
        const lcov = path.join(cwd, 'coverage', 'lcov.info');
        // a failed run writes none, and an old one would pass for it
        rmSync(lcov, { force: true });
        const { status } = spawnSync(
            'pnpm',
            [
                'exec',
                'vitest',
                '--run',
                ...args,
                '--coverage',
                '--coverage.reporter=lcov',
                // coverage slows the run enough to time out passing tests
                '--testTimeout=30000',
                '--hookTimeout=30000',
            ],
            { cwd, stdio: 'inherit', env: { ...process.env, ...env } },
        );
        if (status !== 0) return status ?? 1;
        reports.push(lineStatuses(readFileSync(lcov, 'utf8'), prefix));
    }

    const changed = changedLines(
        git('diff', '-U0', '--no-color', '--no-ext-diff', from),
    );
    const untracked = git('ls-files', '--others', '--exclude-standard', '-z');
    for (const file of untracked.split('\0').filter(Boolean)) {
        const length = readFileSync(path.join(root, file), 'utf8').split(
            '\n',
        ).length;
        changed.set(file, new Set(Array.from({ length }, (_, i) => i + 1)));
    }

    const ignored = ignorePatterns(
        readFileSync(path.join(root, 'codecov.yml'), 'utf8'),
    );
    const found = uncovered(changed, reports, ignored);
    for (const { file, line, status } of found) {
        console.log(`${file}:${line} ${status}`);
    }
    console.log(
        found.length
            ? `\n${found.length} changed lines not fully covered (base ${base}).`
            : `\nEvery changed line is covered (base ${base}).`,
    );
    return found.length ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    process.exitCode = main(process.argv[2]);
}
