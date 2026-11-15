import type { Browser } from '@playwright/test';
import { test, expect } from './fixtures';

// #216: on touch Chrome implicitly captures the pointer to the touched child (a Button's icon or label). startDrag's own capture on the
// button takes it over, which fires lostpointercapture on that child; that handoff must not cancel the drag.
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;

async function phone(browser: Browser) {
	const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 400, height: 700 } });
	const page = await ctx.newPage();
	await page.goto(`${base}/__harness`);
	await page.locator('#stage[data-ready="true"]').waitFor();
	await page.evaluate(() => {
		const w = window as any;
		const { startDrag } = w.__h.lib.drag;
		const btn = document.createElement('button');
		btn.id = 'dragbtn';
		btn.style.cssText = 'position:fixed;left:100px;top:100px;width:120px;height:60px;display:flex;gap:8px;padding:0;touch-action:none';
		btn.innerHTML = '<svg id="ic" width="30" height="40" style="flex:none"></svg><span id="lb" style="flex:1">Drag</span>';
		document.body.append(btn);
		w.__log = [];
		btn.addEventListener('pointerdown', (e: PointerEvent) => {
			startDrag(e, { move: (_: PointerEvent, dx: number, dy: number) => w.__log.push(['move', Math.round(dx), Math.round(dy)]), end: (ev: PointerEvent, c: boolean) => w.__log.push(['end', ev.type, c]) });
		});
	});
	return { ctx, page };
}

test.describe('startDrag with a touch implicit capture (#216)', () => {
	for (const child of ['#ic', '#lb'])
		test(`a touch drag that starts on the button's ${child} keeps going`, async ({ browser }) => {
			const { ctx, page } = await phone(browser);
			const cdp = await ctx.newCDPSession(page);
			const box = (await page.locator(child).boundingBox())!;
			const x = box.x + box.width / 2, y = box.y + box.height / 2;
			const touch = (type: string, dx = 0, dy = 0) => cdp.send('Input.dispatchTouchEvent', { type: type as any, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y: y + dy }] });
			await touch('touchStart');
			await touch('touchMove', 10, 0);
			await touch('touchMove', 30, 5);
			await touch('touchMove', 60, 10);
			await touch('touchEnd');
			const log = (await page.evaluate(() => (window as any).__log)) as unknown[][];
			expect(log.filter((l) => l[0] === 'move').length).toBeGreaterThanOrEqual(2);
			expect(log.at(-1)).toEqual(['end', 'pointerup', false]);
			expect(log.filter((l) => l[0] === 'end')).toHaveLength(1);
			await ctx.close();
		});

	test('a lostpointercapture on a child is ignored, on the capture target it cancels', async ({ browser }) => {
		const { ctx, page } = await phone(browser);
		const fire = (sel: string, type: string) => page.evaluate(([s, t]) => document.querySelector(s)!.dispatchEvent(new PointerEvent(t, { pointerId: 9, bubbles: true, clientX: 1, clientY: 1 })), [sel, type] as const);
		const down = () => page.evaluate(() => document.querySelector('#lb')!.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, bubbles: true, button: 0 })));
		await down();
		await fire('#lb', 'lostpointercapture');
		await fire('#lb', 'pointermove');
		expect(((await page.evaluate(() => (window as any).__log)) as unknown[][]).map((l) => l[0])).toEqual(['move']);
		await fire('#dragbtn', 'lostpointercapture');
		expect(((await page.evaluate(() => (window as any).__log)) as unknown[][]).at(-1)).toEqual(['end', 'lostpointercapture', true]);
		await ctx.close();
	});
});
