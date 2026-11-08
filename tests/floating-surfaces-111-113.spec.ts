import { test, expect } from './fixtures';
import { wanted } from './helpers';

// #111 FloatingPanel max height, #112 popover markers + outside clicks, #113 docked bottom Drawer with a percentage height.

if (wanted('FloatingPanel'))
	test.describe('FloatingPanel height and outside clicks', () => {
		const base = { anchor: 'top-left', title: true, toggle: 'never', open: true, count: 1 };
		const fp = (h: any, i = 0) => h.stage.getByTestId(`fp-${i}`);
		const rect = async (loc: any) => (await loc.boundingBox())!;

		test('a tall panel is capped to its parent: header stays, body scrolls', async ({ h }) => {
			await h.mount('FloatingPanel', { ...base, rest: { controls: 20, canvasHeight: 240 } });
			const canvas = await rect(h.stage.getByTestId('canvas'));
			const panel = await rect(fp(h));
			expect(panel.height).toBeLessThanOrEqual(240 - 24 + 1);
			expect(panel.y - canvas.y).toBeCloseTo(12, 0);
			const body = fp(h).locator('.body');
			expect(await body.evaluate((e: HTMLElement) => e.scrollHeight > e.clientHeight)).toBe(true);
			expect(await body.evaluate((e: Element) => getComputedStyle(e).overflowY)).toBe('auto');
			const head = await rect(fp(h).locator('header'));
			await fp(h).getByTestId('ctl-0-19').scrollIntoViewIfNeeded();
			expect((await rect(fp(h).locator('header'))).y).toBe(head.y);
			const last = await rect(fp(h).getByTestId('ctl-0-19'));
			const bb = await rect(body);
			expect(last.y + last.height).toBeLessThanOrEqual(bb.y + bb.height + 1);
		});

		test('stacked panels: the second is capped to what the first leaves, and resizing recomputes', async ({ h }) => {
			await h.mount('FloatingPanel', { ...base, stack: true, count: 2, rest: { controls: 20, canvasHeight: 600 } });
			await h.settle(150);
			const canvas = await rect(h.stage.getByTestId('canvas'));
			const [a, b] = [await rect(fp(h, 0)), await rect(fp(h, 1))];
			expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
			expect(b.y + b.height).toBeLessThanOrEqual(canvas.y + canvas.height - 12 + 1);
			expect(await fp(h, 1).locator('header').isVisible()).toBe(true);
			await h.stage.getByTestId('canvas').evaluate((e: HTMLElement) => (e.style.height = '300px'));
			await h.settle(150);
			expect((await rect(fp(h, 0))).height).toBeLessThanOrEqual(300 - 24 + 1);
			await h.stage.getByTestId('canvas').evaluate((e: HTMLElement) => (e.style.height = '900px'));
			await h.settle(150);
			expect((await rect(fp(h, 0))).height).toBeGreaterThan(300);
		});

		test('maxHeight sets --tr-fp-max-h and caps the panel', async ({ h }) => {
			await h.mount('FloatingPanel', { ...base, rest: { controls: 20, maxHeight: '150px' } });
			expect(await fp(h).evaluate((e: HTMLElement) => e.style.getPropertyValue('--tr-fp-max-h'))).toBe('150px');
			expect((await rect(fp(h))).height).toBeLessThanOrEqual(150.5);
			expect(await fp(h).locator('header').isVisible()).toBe(true);
		});

		test('bottom-anchored panels are capped too', async ({ h }) => {
			await h.mount('FloatingPanel', { ...base, anchor: 'bottom-right', rest: { controls: 20, canvasHeight: 240 } });
			expect((await rect(fp(h))).height).toBeLessThanOrEqual(240 - 24 + 1);
		});

		test('closeOnOutside: a click on the page closes it and calls onclose; inside clicks do not', async ({ h }) => {
			await h.mount('FloatingPanel', { ...base, rest: { closeOnOutside: true } }, { fns: { onclose: '(ev) => () => ev("close")' } });
			await fp(h).getByTestId('fp-btn-0').click();
			await expect(fp(h)).toHaveAttribute('data-open', 'true');
			await h.stage.getByTestId('outside').click();
			await expect(fp(h)).toHaveAttribute('data-open', 'false');
			expect((await h.events('close')).length).toBe(1);
			await h.stage.getByTestId('outside').click();
			expect((await h.events('close')).length).toBe(1);
		});

		test('without closeOnOutside the page click leaves it open', async ({ h }) => {
			await h.mount('FloatingPanel', { ...base });
			await h.stage.getByTestId('outside').click();
			await expect(fp(h)).toHaveAttribute('data-open', 'true');
		});

		test('closeOnOutside: popovers owned from inside the panel (nested, even rendered elsewhere) count as inside', async ({ h }) => {
			await h.mount('FloatingPanel', { ...base, rest: { closeOnOutside: true, nested: true } });
			await fp(h).getByRole('combobox', { name: 'Pick' }).click();
			await h.stage.getByRole('option', { name: 'Beta' }).click();
			await expect(h.stage.getByTestId('picked')).toHaveText('b');
			await expect(fp(h)).toHaveAttribute('data-open', 'true');
			await fp(h).getByRole('button', { name: 'Actions' }).click();
			await h.stage.getByRole('menuitem', { name: 'First' }).click();
			await expect(fp(h)).toHaveAttribute('data-open', 'true');
			await fp(h).getByTestId('open-pop').click();
			const outer = h.stage.getByTestId('outer-pop');
			await expect(outer).toBeVisible();
			expect(await outer.evaluate((e) => !e.closest('.fp'))).toBe(true);
			await outer.getByRole('combobox', { name: 'Inner' }).click();
			await h.stage.getByRole('option', { name: 'Alpha' }).click();
			await expect(fp(h)).toHaveAttribute('data-open', 'true');
			await h.stage.getByTestId('outside').click();
			await expect(fp(h)).toHaveAttribute('data-open', 'false');
		});

		test('every floating surface carries the marker and an owner that exists', async ({ h }) => {
			await h.mount('FloatingPanel', { ...base, rest: { nested: true } });
			await fp(h).getByTestId('open-pop').click();
			await h.stage.getByTestId('outer-pop').getByRole('combobox', { name: 'Inner' }).click();
			const pops = h.stage.locator('[data-tr-popover]');
			expect(await pops.count()).toBe(2);
			for (const p of await pops.all()) {
				const owner = await p.getAttribute('data-tr-owner');
				expect(owner).toBeTruthy();
				expect(await h.page.evaluate((id: string) => !!document.getElementById(id), owner!)).toBe(true);
			}
		});
	});

if (wanted('Drawer'))
	test.describe('Drawer docked bottom with a percentage height (#113)', () => {
		const narrow = async (h: any) => { await h.page.setViewportSize({ width: 600, height: 900 }); };
		const geo = (h: any) =>
			h.page.evaluate(() => {
				const p = document.querySelector('[data-testid=parent]')!.getBoundingClientRect();
				const a = document.querySelector('aside')!;
				const body = a.querySelector('.body') as HTMLElement;
				const items = a.querySelectorAll('li');
				const last = items[items.length - 1].getBoundingClientRect();
				const b = body.getBoundingClientRect();
				return { parent: p.height, aside: a.getBoundingClientRect().height, frame: a.querySelector('.frame')!.getBoundingClientRect().height, body: b.height, bodyScroll: body.scrollHeight, bodyBottom: b.bottom, lastTop: last.top, lastBottom: last.bottom, asideBottom: a.getBoundingClientRect().bottom, clientH: body.clientHeight };
			});

		test('the aside resolves the percentage against its parent, immediately and after the transition', async ({ h }) => {
			await narrow(h);
			await h.mount('DrawerList', {}, { width: 400 });
			// immediately (mid-transition): never taller than the final height
			const early = await geo(h);
			expect(early.aside).toBeLessThanOrEqual(500 * 0.42 + 1);
			await h.settle(400);
			const done = await geo(h);
			expect(Math.abs(done.aside - 210)).toBeLessThan(1.5);
			// the frame fills the aside (it used to take 42% of the aside's 42%)
			expect(Math.abs(done.frame - done.aside + 1)).toBeLessThan(3);
			expect(done.body).toBeGreaterThan(100);
			// the body scrolls and the last item is reachable
			expect(done.bodyScroll).toBeGreaterThan(done.clientH);
			await h.page.locator('aside li').last().scrollIntoViewIfNeeded();
			const after = await geo(h);
			expect(after.lastBottom).toBeLessThanOrEqual(after.bodyBottom + 1);
			expect(after.lastBottom).toBeLessThanOrEqual(after.asideBottom + 1);
		});

		test('the last item is reachable straight after opening', async ({ h }) => {
			await narrow(h);
			await h.mount('DrawerList', {}, { width: 400 });
			await h.set('open', false);
			await h.settle(400);
			await h.set('open', true);
			await h.page.locator('aside .body').evaluate((b: HTMLElement) => (b.scrollTop = b.scrollHeight));
			const g = await geo(h);
			expect(g.lastBottom).toBeLessThanOrEqual(g.bodyBottom + 1);
			expect(g.aside).toBeLessThanOrEqual(500 * 0.42 + 1);
		});

		test('a length height keeps working, and a percentage width on a side drawer resolves against the parent', async ({ h }) => {
			await narrow(h);
			await h.mount('DrawerList', { rest: { height: '200px' } }, { width: 400 });
			await h.settle(400);
			expect(Math.abs((await geo(h)).aside - 200)).toBeLessThan(1.5);
			await h.page.setViewportSize({ width: 1100, height: 900 });
			await h.mount('DrawerList', { rest: { width: '50%', bottomBelow: 0 } }, { width: 400 });
			await h.settle(400);
			expect(Math.abs((await h.page.locator('aside').boundingBox())!.width - 200)).toBeLessThan(1.5);
			expect(Math.abs((await h.page.locator('aside .frame').boundingBox())!.width - 199)).toBeLessThan(3);
		});
	});
