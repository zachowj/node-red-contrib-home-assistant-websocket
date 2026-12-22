import type { BrowserCommand } from 'vitest/node';

// How long a mouse rests before and after it crosses the list
const PAUSE = 100;

/**
 * Drags `from` onto `to` (Playwright selectors) at something like a person's
 * pace. `userEvent.dragAndDrop` is too fast for SortableJS, which ignores
 * `dragover` until a timer after `dragstart` has run, and for a moment after
 * each swap: the row then stays put, or stops short.
 */
export const dragSlowly: BrowserCommand<[from: string, to: string]> = async (
    context,
    from,
    to,
) => {
    const { page } = context;
    const frame = await context.frame();
    const source = frame.locator(from);
    const box = (await source.boundingBox())!;

    await source.hover();
    await page.mouse.down();
    // far enough to start the drag, still on the handle
    await page.mouse.move(box.x + box.width / 2 + 5, box.y + box.height / 2, {
        steps: 5,
    });
    await page.waitForTimeout(PAUSE);
    // in steps, as SortableJS moves a row into another list on a later
    // `dragover` than the first one over it; and after the target again if a
    // swap on the way moved it from under the mouse
    let at = { x: 0, y: 0 };
    for (let leg = 0; leg < 3; leg++) {
        const target = (await frame.locator(to).boundingBox())!;
        const centre = {
            x: target.x + target.width / 2,
            y: target.y + target.height / 2,
        };
        if (centre.x === at.x && centre.y === at.y) break;
        await page.mouse.move(centre.x, centre.y, { steps: 10 });
        await page.waitForTimeout(PAUSE);
        at = centre;
    }
    await page.mouse.up();
};
