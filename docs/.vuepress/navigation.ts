import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export { cookbookGroups, guideGroups, nodeGroups } from './navigation-data';
import { cookbookGroups, guideGroups, nodeGroups } from './navigation-data';
import type { NavGroup } from './navigation-data';

/** Pages deliberately outside the sidebars. */
const ignored = new Set<string>(['/faq']);

const toLink = (docsDir: string, file: string) => {
    const rel = relative(docsDir, file).replace(/\\/g, '/');
    return '/' + rel.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '');
};

const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        return statSync(p).isDirectory()
            ? walk(p)
            : p.endsWith('.md')
              ? [p]
              : [];
    });

/**
 * Throws when a page under node/, cookbook/, guides/, help/, contributing/
 * or the site root is in no group (an orphan), is in several, or a group
 * links to a page that does not exist. custom-integration/ is skipped: CI
 * copies it in from hass-node-red.
 */
export function checkNavigation(docsDir: string): void {
    const rootPages = readdirSync(docsDir)
        .filter((name) => name.endsWith('.md') && name !== 'index.md')
        .map((name) => join(docsDir, name));
    const sections: [string[], NavGroup[], string[]][] = [
        [['node'], nodeGroups, []],
        [['cookbook'], cookbookGroups, []],
        [['guides', 'help', 'contributing'], guideGroups, rootPages],
    ];
    const problems: string[] = [];
    for (const [dirs, groups, extraFiles] of sections) {
        const listed = groups.flatMap((g) => g.items.map((i) => i.link));
        const seen = new Set<string>();
        for (const link of listed) {
            if (seen.has(link)) problems.push(`${link}: listed twice`);
            seen.add(link);
            const base = join(docsDir, link);
            const exists =
                existsSync(`${base}.md`) || existsSync(join(base, 'index.md'));
            if (!exists) problems.push(`${link}: page not found`);
        }
        const files = [
            ...dirs.flatMap((d) => walk(join(docsDir, d))),
            ...extraFiles,
        ];
        for (const file of files) {
            const link = toLink(docsDir, file);
            if (ignored.has(link)) continue;
            // Section landings (/node/, /cookbook/) are index pages, not group items.
            if (dirs.some((d) => link === `/${d}/`) && dirs.length === 1) {
                continue;
            }
            if (!seen.has(link)) problems.push(`${link}: not in any group`);
        }
    }
    if (problems.length) {
        throw new Error(
            `docs navigation is out of sync:\n  ${problems.join('\n  ')}`,
        );
    }
}
