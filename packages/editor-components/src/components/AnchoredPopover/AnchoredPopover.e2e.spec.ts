import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import { AnchoredPopover } from './AnchoredPopover.js';

interface Fixture {
    scroller: HTMLElement;
    anchor: HTMLElement;
    pop: AnchoredPopover;
    closed: number;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const frames = async (n = 3) => {
    for (let i = 0; i < n; i++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    await sleep(30);
};

// The anchor sits in an overflow:auto "tray" so the popover must escape clipping.
async function mount(anchorTop = 20): Promise<Fixture> {
    const scroller = document.createElement('div');
    scroller.style.cssText =
        'position:fixed;left:40px;top:10px;width:300px;height:200px;overflow:auto;';
    const spacer = document.createElement('div');
    spacer.style.cssText = `height:${anchorTop}px`;
    const anchor = document.createElement('input');
    anchor.style.cssText = 'display:block;width:200px;height:24px;';
    const tail = document.createElement('div');
    tail.style.cssText = 'height:800px';
    scroller.append(spacer, anchor, tail);
    const pop = document.createElement('ha-ws-anchored-popover');
    const content = document.createElement('div');
    content.className = 'content';
    content.style.cssText = 'height:60px;background:#eee';
    content.textContent = 'items';
    pop.append(content);
    document.body.append(scroller, pop);
    pop.anchor = anchor;
    const fx: Fixture = { scroller, anchor, pop, closed: 0 };
    pop.addEventListener('popover-close', () => fx.closed++);
    await pop.updateComplete;
    return fx;
}

async function open(fx: Fixture): Promise<void> {
    fx.pop.open = true;
    await fx.pop.updateComplete;
    await frames();
}

// Same width, left edge and just under the anchor
function expectJustBelow(fx: Fixture): void {
    const a = fx.anchor.getBoundingClientRect();
    const p = fx.pop.getBoundingClientRect();
    expect(Math.abs(p.left - a.left)).toBeLessThan(2);
    expect(Math.abs(p.width - a.width)).toBeLessThan(2);
    expect(p.top - a.bottom).toBeGreaterThanOrEqual(0);
    expect(p.top - a.bottom).toBeLessThan(8);
}

function pressKey(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
    });
    document.body.dispatchEvent(event);
    return event;
}

// A host whose shadow root holds the fixture's scroller and popover
function intoShadowRoot(fx: Fixture): void {
    const host = document.createElement('div');
    document.body.append(host);
    host.attachShadow({ mode: 'open' }).append(fx.scroller, fx.pop);
}

afterEach(() => {
    document.body.innerHTML = '';
    AnchoredPopover.forceFallback = false;
});

describe.each([
    ['css anchor positioning', false],
    ['js fallback', true],
])('ha-ws-anchored-popover (%s)', (_name, fallback) => {
    const setup = () => {
        AnchoredPopover.forceFallback = fallback;
    };

    it('opens in the top layer, manual, with UA styles reset', async () => {
        setup();
        const fx = await mount();
        await open(fx);
        expect(fx.pop.getAttribute('popover')).toBe('manual');
        expect(fx.pop.matches(':popover-open')).toBe(true);
        const cs = getComputedStyle(fx.pop);
        expect(cs.marginLeft).toBe('0px');
        expect(cs.marginRight).toBe('0px');
        expect(fx.pop.getBoundingClientRect().height).toBeGreaterThan(0);
    });

    it('reports which positioning path is in use', async () => {
        setup();
        const fx = await mount();
        await open(fx);
        const native = !fallback && CSS.supports('anchor-name: --a');
        expect(fx.pop.mode).toBe(native ? 'anchor' : 'js');
    });

    it('sits just below the anchor with the same width', async () => {
        setup();
        const fx = await mount();
        await open(fx);
        expectJustBelow(fx);
    });

    it('lines up with the end of the anchor when asked to', async () => {
        setup();
        const fx = await mount();
        fx.scroller.style.left = '100px';
        fx.pop.align = 'end';
        fx.pop.style.minWidth = '260px';
        await open(fx);
        const a = fx.anchor.getBoundingClientRect();
        const p = fx.pop.getBoundingClientRect();
        expect(Math.abs(p.right - a.right)).toBeLessThan(2);
        expect(p.width).toBeGreaterThanOrEqual(260);
    });

    it('flips above when there is no room below', async () => {
        setup();
        const fx = await mount();
        fx.scroller.style.top = `${window.innerHeight - 60}px`;
        fx.scroller.style.height = '60px';
        fx.scroller.scrollTop = 0;
        await frames();
        // Anchor is at 20px inside the scroller, near viewport bottom.
        await open(fx);
        const a = fx.anchor.getBoundingClientRect();
        const p = fx.pop.getBoundingClientRect();
        expect(p.bottom).toBeLessThanOrEqual(a.top + 1);
    });

    // Leaves `room` px between the bottom of the anchor and the viewport's.
    const nearBottom = (fx: Fixture, room: number) => {
        fx.scroller.style.top = `${window.innerHeight - room - 44}px`;
        fx.scroller.style.height = '44px';
    };
    const isBelow = (fx: Fixture) =>
        fx.pop.getBoundingClientRect().top >=
        fx.anchor.getBoundingClientRect().bottom;

    it('stays below when the content fits in a small space', async () => {
        setup();
        const fx = await mount();
        nearBottom(fx, 100);
        await open(fx);
        expect(isBelow(fx)).toBe(true);
    });

    it('flips above when the content outgrows the space below', async () => {
        setup();
        const fx = await mount();
        nearBottom(fx, 100);
        await open(fx);
        fx.pop.querySelector<HTMLElement>('.content')!.style.height = '250px';
        await frames(5);
        const a = fx.anchor.getBoundingClientRect();
        const p = fx.pop.getBoundingClientRect();
        expect(p.bottom).toBeLessThanOrEqual(a.top + 1);
    });

    it('follows the anchor when an ancestor scrolls', async () => {
        setup();
        const fx = await mount(100);
        await open(fx);
        fx.scroller.scrollTop = 30;
        await frames();
        const a = fx.anchor.getBoundingClientRect();
        const p = fx.pop.getBoundingClientRect();
        expect(p.top - a.bottom).toBeGreaterThanOrEqual(0);
        expect(p.top - a.bottom).toBeLessThan(8);
    });

    it('follows the anchor when it is resized', async () => {
        setup();
        const fx = await mount();
        await open(fx);
        fx.anchor.style.width = '120px';
        await frames();
        const a = fx.anchor.getBoundingClientRect();
        const p = fx.pop.getBoundingClientRect();
        expect(Math.abs(p.width - a.width)).toBeLessThan(2);
    });

    it('closes when the anchor scrolls out of its scroll container', async () => {
        setup();
        const fx = await mount(20);
        await open(fx);
        fx.scroller.scrollTop = 300;
        await frames(5);
        expect(fx.pop.open).toBe(false);
        expect(fx.pop.matches(':popover-open')).toBe(false);
        expect(fx.closed).toBe(1);
    });

    it('closes on Escape and stops propagation only while open', async () => {
        setup();
        const fx = await mount();
        const seen: boolean[] = [];
        const spy = (e: KeyboardEvent) => seen.push(e.key === 'Escape');
        window.addEventListener('keydown', spy);
        try {
            // Closed: Escape is not consumed.
            document.body.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
            );
            expect(seen).toEqual([true]);

            await open(fx);
            document.body.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
            );
            expect(seen).toEqual([true]);
            expect(fx.pop.open).toBe(false);
            expect(fx.closed).toBe(1);
        } finally {
            window.removeEventListener('keydown', spy);
        }
    });

    it('cancels the default action of the Escape it consumes', async () => {
        setup();
        const fx = await mount();
        await open(fx);
        expect(pressKey('Escape').defaultPrevented).toBe(true);
    });

    it('leaves the Escape that ends an IME composition alone', async () => {
        setup();
        const fx = await mount();
        await open(fx);
        pressKey('Escape', { isComposing: true });
        expect(fx.pop.open).toBe(true);
    });

    it('closes only the last opened popover on each Escape', async () => {
        setup();
        const first = await mount();
        const second = await mount();
        await open(first);
        await open(second);
        pressKey('Escape');
        expect([first.pop.open, second.pop.open]).toEqual([true, false]);
        pressKey('Escape');
        expect(first.pop.open).toBe(false);
    });

    it('is shown again after being moved in the DOM', async () => {
        setup();
        const fx = await mount();
        await open(fx);
        const wrapper = document.createElement('div');
        document.body.append(wrapper);
        wrapper.append(fx.pop);
        await fx.pop.updateComplete;
        await frames();
        expect(fx.pop.matches(':popover-open')).toBe(true);
        expect(isBelow(fx)).toBe(true);
    });

    it('waits for a connection when opened while detached', async () => {
        setup();
        const fx = await mount();
        fx.pop.open = true;
        fx.pop.remove();
        await fx.pop.updateComplete;
        expect(fx.pop.matches(':popover-open')).toBe(false);
        document.body.append(fx.pop);
        await frames();
        expect(fx.pop.matches(':popover-open')).toBe(true);
    });

    it('works with anchor and popover inside one shadow root', async () => {
        setup();
        const fx = await mount();
        intoShadowRoot(fx);
        await open(fx);
        expectJustBelow(fx);
    });

    it('follows and closes with a scroller inside a shadow root', async () => {
        setup();
        const fx = await mount(100);
        intoShadowRoot(fx);
        await open(fx);
        fx.scroller.scrollTop = 30;
        await frames();
        expectJustBelow(fx);
        fx.scroller.scrollTop = 300;
        await frames(5);
        expect(fx.pop.open).toBe(false);
    });

    it('stays attached to an anchor in another tree', async () => {
        setup();
        const fx = await mount();
        const host = document.createElement('div');
        host.style.cssText =
            'position:fixed;left:30px;top:40px;width:150px;height:24px';
        document.body.append(host);
        host.attachShadow({ mode: 'open' }).append(fx.pop);
        fx.anchor = host as HTMLInputElement;
        fx.pop.anchor = host;
        await open(fx);
        expectJustBelow(fx);
    });

    it('never covers the anchor when neither side has enough room', async () => {
        setup();
        const { innerWidth, innerHeight } = window;
        await page.viewport(innerWidth, 400);
        try {
            const fx = await mount();
            fx.scroller.style.top = '180px';
            fx.pop.querySelector<HTMLElement>('.content')!.style.height =
                '1000px';
            await open(fx);
            const a = fx.anchor.getBoundingClientRect();
            const p = fx.pop.getBoundingClientRect();
            expect(p.top).toBeGreaterThanOrEqual(0);
            expect(p.bottom).toBeLessThanOrEqual(window.innerHeight);
            expect(p.bottom <= a.top + 1 || p.top >= a.bottom - 1).toBe(true);
        } finally {
            await page.viewport(innerWidth, innerHeight);
        }
    });

    it('leaves the anchor its own anchor-name', async () => {
        setup();
        const fx = await mount();
        fx.anchor.style.setProperty('anchor-name', '--mine');
        const own = fx.anchor.style.getPropertyValue('anchor-name');
        await open(fx);
        fx.pop.open = false;
        await fx.pop.updateComplete;
        expect(fx.anchor.style.getPropertyValue('anchor-name')).toBe(own);
    });

    it('does not consume other keys', async () => {
        setup();
        const fx = await mount();
        await open(fx);
        let seen = 0;
        const spy = () => seen++;
        window.addEventListener('keydown', spy);
        document.body.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'a', bubbles: true }),
        );
        window.removeEventListener('keydown', spy);
        expect(seen).toBe(1);
        expect(fx.pop.open).toBe(true);
    });

    it('closes on an outside click but not on inside or anchor clicks', async () => {
        setup();
        const fx = await mount();
        await open(fx);
        fx.pop.querySelector('.content')!.dispatchEvent(
            new PointerEvent('pointerdown', {
                bubbles: true,
                composed: true,
            }),
        );
        fx.anchor.dispatchEvent(
            new PointerEvent('pointerdown', { bubbles: true, composed: true }),
        );
        expect(fx.pop.open).toBe(true);
        document.body.dispatchEvent(
            new PointerEvent('pointerdown', { bubbles: true, composed: true }),
        );
        expect(fx.pop.open).toBe(false);
        expect(fx.closed).toBe(1);
    });

    it('can be reopened after closing', async () => {
        setup();
        const fx = await mount();
        await open(fx);
        fx.pop.open = false;
        await fx.pop.updateComplete;
        expect(fx.pop.matches(':popover-open')).toBe(false);
        await open(fx);
        expect(fx.pop.matches(':popover-open')).toBe(true);
    });
});
