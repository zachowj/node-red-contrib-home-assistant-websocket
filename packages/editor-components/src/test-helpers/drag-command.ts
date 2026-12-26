import type { BrowserCommand } from 'vitest/node';

// How long a mouse rests before and after it crosses the list
const PAUSE = 100;

/**
 * Drags `from` onto `to` (Playwright selectors) at something like a person's
 * pace. `userEvent.dragAndDrop` is too fast for SortableJS, which ignores
 * `dragover` until a timer after `dragstart` has run, and for a moment after
 * each swap: the row then stays put, or stops short.
 */
export const dragSlowly: BrowserCommand<
    [from: string, to: string, options?: { steps?: number }]
> = async (context, from, to, { steps } = {}) => {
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
    if (steps) {
        // SortableJS moves a row into another list on a later `dragover`
        // than the first one over it. That can move the target, by an amount
        // that depends on the fonts, so aim again where it is now
        for (let aim = 0; aim < 2; aim++) {
            const target = (await frame.locator(to).boundingBox())!;
            await page.mouse.move(
                target.x + target.width / 2,
                target.y + target.height / 2,
                { steps },
            );
            await page.waitForTimeout(PAUSE * 2);
        }
    } else {
        await frame.locator(to).hover();
    }
    await page.waitForTimeout(PAUSE);
    await page.mouse.up();
};
