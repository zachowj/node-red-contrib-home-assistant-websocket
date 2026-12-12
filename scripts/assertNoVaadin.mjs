/**
 * Fails the build if any `@vaadin` module ends up in a bundle.
 * `@ha-websocket/editor-components` still lists Vaadin as a dependency until
 * it is replaced; none of it may reach `dist/`.
 *
 * @param {{ inputs: Record<string, unknown> }} metafile esbuild metafile
 */
export function assertNoVaadin(metafile) {
    const offenders = Object.keys(metafile.inputs).filter((input) =>
        input.includes('@vaadin/'),
    );
    if (offenders.length > 0) {
        throw new Error(
            `@vaadin modules must not be bundled into dist/:\n  ${offenders.join('\n  ')}`,
        );
    }
}
