import fs from 'fs/promises';
import path from 'path';

const INCLUDE = /<!--\s*@include:\s*@snippets\/(\S+)\s*-->/g;

/**
 * Put the text of each `<!-- @include: @snippets/... -->` in its place, as the
 * docs site does, for renderers without VuePress's include plugin. Only whole
 * files are supported: no line ranges, regions or nested includes.
 */
export const includeSnippets = async (markdown, snippetsDir) => {
    const snippets = await Promise.all(
        Array.from(markdown.matchAll(INCLUDE), ([, file]) =>
            fs.readFile(path.join(snippetsDir, file), 'utf-8'),
        ),
    );

    // A replacer function, so `$` in a snippet stays as written
    return markdown.replace(INCLUDE, () => snippets.shift());
};
