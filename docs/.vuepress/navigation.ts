import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export { cookbookGroups, guideGroups, nodeGroups } from './navigation-data';
import { cookbookGroups, guideGroups, nodeGroups } from './navigation-data';
import type { NavGroup } from './navigation-data';

/** Pages deliberately outside the sidebars. */
const ignored = new Set<string>([]);
/** Pulled in by CI from hass-node-red; not in the repo. */
const ignoredDirs = ['guide/custom_integration'];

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
 * Throws when a page under node/, cookbook/ or guide/ is in no group (an
 * orphan), is in several, or a group links to a page that does not exist.
 */
export function checkNavigation(docsDir: string): void {
    const sections: [string, NavGroup[]][] = [
        ['node', nodeGroups],
        ['cookbook', cookbookGroups],
        ['guide', guideGroups],
    ];
    const problems: string[] = [];
    for (const [section, groups] of sections) {
        const listed = groups.flatMap((g) => g.items.map((i) => i.link));
        const seen = new Set<string>();
        for (const link of listed) {
            if (seen.has(link)) problems.push(`${link}: listed twice`);
            seen.add(link);
            const base = join(docsDir, link);
            const exists =
                existsSync(`${base}.md`) ||
                existsSync(join(base, 'index.md')) ||
                (link === '/guide/' && existsSync(join(base, 'index.md')));
            if (!exists) problems.push(`${link}: page not found`);
        }
        for (const file of walk(join(docsDir, section))) {
            const link = toLink(docsDir, file);
            const rel = relative(docsDir, file).replace(/\\/g, '/');
            if (ignoredDirs.some((d) => rel.startsWith(d))) continue;
            if (ignored.has(link)) continue;
            // Index pages: /node/, /cookbook/ are section landings
            if (link === `/${section}/` && section !== 'guide') continue;
            if (!seen.has(link)) problems.push(`${link}: not in any group`);
        }
    }
    if (problems.length) {
        throw new Error(
            `docs navigation is out of sync:\n  ${problems.join('\n  ')}`,
        );
    }
}
