// `pnpm check:wire`: bundles the TypeScript check and runs it.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const outdir = path('../node_modules/.cache/check-wire');

await build({
    // node-red.ts runs in a process of its own
    entryPoints: [path('check-wire/main.ts'), path('check-wire/node-red.ts')],
    outdir,
    outbase: path('check-wire'),
    outExtension: { '.js': '.mjs' },
    bundle: true,
    packages: 'external',
    platform: 'node',
    format: 'esm',
});
const { main } = await import(`${outdir}/main.mjs`);

try {
    await main(process.argv.slice(2), {
        rootDir: path('..'),
        workRoot: outdir,
        nodeRedScript: `${outdir}/node-red.mjs`,
    });
    process.exit(0);
} catch (error) {
    console.error(error.message);
    process.exit(1);
}
