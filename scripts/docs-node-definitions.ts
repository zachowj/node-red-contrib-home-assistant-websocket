import {
    copyFileSync,
    existsSync,
    mkdirSync,
    readFileSync,
    writeFileSync,
} from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

/**
 * A node type's look in a flow render (the fork's `nodeDefinitions` entry).
 * Also imported (type only) by the docs `ExampleFlow` component.
 */
export interface NodeDefinition {
    color: string;
    /** Path of the icon file, relative to the output folder. */
    icon: string;
    /** Palette label, used when the node has no name. */
    label: string;
    inputs: number;
}

export interface GenerateOptions {
    /** Repository root. */
    root: string;
    /** Folder the definitions JSON and `icons/` are written to. */
    outDir: string;
}

// Config nodes live in the config sidebar and are never drawn on a canvas
const CONFIG_NODE_TYPES = new Set([
    'server',
    'ha-device-config',
    'ha-entity-config',
]);
// Editor icons are either an `icons/` file or `font-awesome/fa-<name>`
const FA_PREFIX = 'font-awesome/';
// Font Awesome 4's SVG font metrics: em height and ascent above the baseline
const FA_UNITS_PER_EM = 1792;
const FA_ASCENT = 1536;
// Glyph box drawn in the SVG: a square with room round the glyph, like the editor
const FA_BOX = 2560;
// Hand-tuned vertical shift so glyphs sit optically centred in the box
const FA_VERTICAL_NUDGE = 128;

const read = (file: string) => readFileSync(file, 'utf8');

/**
 * First `key: <value>,` line of a registration; the value is the raw source text.
 *
 * Registrations are regex-parsed, not imported: the editor sources use
 * browser-only globals (`RED`, `$`, `window`) and Lit components, so they can't
 * be loaded under Node. The registrations are plain object literals, which a
 * line-based match reads reliably. A change that breaks it fails the build
 * through the "Incomplete editor registration" error.
 */
function registrationField(source: string, key: string): string | undefined {
    return source.match(
        new RegExp(`^\\s+${key}:\\s*([^{\\n][^\\n]*?),?\\s*$`, 'm'),
    )?.[1];
}

function stringLiteral(source: string): string | undefined {
    return source.match(/^['"`](.*)['"`]$/)?.[1];
}

function colorValues(root: string): Record<string, string> {
    const source = read(join(root, 'src/editor/ha.ts'));
    const enumBody = source.match(/enum NodeColor \{([^}]*)\}/)?.[1] ?? '';
    return Object.fromEntries(
        [...enumBody.matchAll(/(\w+)\s*=\s*'(#[0-9A-Fa-f]{6})'/g)].map((m) => [
            m[1],
            m[2],
        ]),
    );
}

/**
 * Node type -> its editor source file, as registered in `src/editor.ts`.
 * Regex-parsed for the same reason as `registrationField`.
 */
function editorFiles(root: string): Record<string, string> {
    const source = read(join(root, 'src/editor.ts'));
    const imports = Object.fromEntries(
        [...source.matchAll(/import (\w+) from '\.\/(nodes\/[^']+)'/g)].map(
            (m) => [m[1], m[2]],
        ),
    );
    const files: Record<string, string> = {};
    for (const m of source.matchAll(
        /registerType\(NodeType\.(\w+),\s*(\w+)\)/g,
    )) {
        const path = imports[m[2]];
        if (!path) continue;
        const file = join(root, 'src', `${path}.ts`);
        files[m[1]] = existsSync(file)
            ? file
            : join(root, 'src', path, 'index.ts');
    }
    return files;
}

/** `NodeType` member name -> node type string. */
function nodeTypes(root: string): Record<string, string> {
    const source = read(join(root, 'packages/migrations/src/const.ts'));
    const body = source.match(/enum NodeType \{([^}]*)\}/)?.[1] ?? '';
    return Object.fromEntries(
        [...body.matchAll(/(\w+)\s*=\s*'([^']+)'/g)].map((m) => [m[1], m[2]]),
    );
}

/** The icon name of a registration; a function icon yields its default branch. */
function iconName(source: string): string {
    const raw = registrationField(source, 'icon') ?? '';
    const literal = stringLiteral(raw);
    if (literal) return literal;
    // `icon: function () { return cond ? 'a.svg' : 'font-awesome/b'; }`
    const body =
        source.match(/^\s+icon:\s*function[\s\S]*?\n\s+\},/m)?.[0] ?? '';
    const literals = [
        ...body.matchAll(/'([^']+(?:\.svg|font-awesome\/[^']+))'/g),
    ];
    return literals.at(-1)?.[1] ?? '';
}

function faGlyphSvg(root: string, name: string): string {
    const fa = join(root, 'node_modules/font-awesome');
    const variable = read(join(fa, 'scss/_variables.scss')).match(
        new RegExp(`\\$fa-var-${name}: "\\\\(\\w+)";`),
    );
    if (!variable) throw new Error(`Unknown Font Awesome icon: ${name}`);
    const glyph = read(join(fa, 'fonts/fontawesome-webfont.svg')).match(
        new RegExp(
            `<glyph[^>]*unicode="&#x${variable[1]};"([^>]*?)\\bd="([^"]+)"`,
        ),
    );
    if (!glyph) throw new Error(`No glyph for Font Awesome icon: ${name}`);
    const advance = Number(glyph[1].match(/horiz-adv-x="(\d+)"/)?.[1] ?? 1536);
    const x = advance / 2 - FA_BOX / 2;
    // Glyph coordinates are y-up from the baseline
    const y = FA_ASCENT - FA_UNITS_PER_EM / 2 - FA_BOX / 2 + FA_VERTICAL_NUDGE;
    return (
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${FA_BOX} ${FA_BOX}">` +
        `<path transform="translate(0 ${FA_ASCENT}) scale(1 -1)" d="${glyph[2]}" fill="#fff"/>` +
        `</svg>\n`
    );
}

/**
 * Builds the flow renderer's node definitions from each palette node's editor
 * registration, and writes them with their icon files to `outDir`.
 */
export function generateNodeDefinitions({
    root,
    outDir,
}: GenerateOptions): Record<string, NodeDefinition> {
    const colors = colorValues(root);
    const types = nodeTypes(root);
    const definitions: Record<string, NodeDefinition> = {};
    const iconsDir = join(outDir, 'icons');
    mkdirSync(iconsDir, { recursive: true });

    for (const [member, file] of Object.entries(editorFiles(root))) {
        const type = types[member];
        if (!type || CONFIG_NODE_TYPES.has(type)) continue;
        const source = read(file);

        const colorName = registrationField(source, 'color')?.match(
            /NodeColor\.(\w+)/,
        )?.[1];
        const label = stringLiteral(
            registrationField(source, 'paletteLabel') ?? '',
        );
        const icon = iconName(source);
        if (!colorName || !colors[colorName] || !label || !icon) {
            throw new Error(`Incomplete editor registration for ${type}`);
        }

        let iconFile: string;
        if (icon.startsWith(FA_PREFIX)) {
            const name = icon.slice(FA_PREFIX.length).replace(/^fa-/, '');
            iconFile = `icons/fa-${name}.svg`;
            writeFileSync(join(outDir, iconFile), faGlyphSvg(root, name));
        } else {
            iconFile = `icons/${icon}`;
            copyFileSync(join(root, 'icons', icon), join(outDir, iconFile));
        }

        // Node-RED draws no input port when `inputs` is not set
        const inputs = Number(
            registrationField(source, 'inputs')?.match(/^\d+$/)?.[0] ?? 0,
        );
        definitions[type] = {
            color: colors[colorName],
            icon: iconFile,
            label,
            inputs,
        };
    }

    mkdirSync(dirname(join(outDir, 'node-definitions.json')), {
        recursive: true,
    });
    writeFileSync(
        join(outDir, 'node-definitions.json'),
        `${JSON.stringify(definitions, null, 2)}\n`,
    );
    return definitions;
}

if (
    process.argv[1] &&
    resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
    const root = resolve(fileURLToPath(import.meta.url), '..', '..');
    const outDir = process.argv[2]
        ? resolve(process.argv[2])
        : join(root, 'docs/.vuepress/public/flow-renderer');
    generateNodeDefinitions({ root, outDir });
}
