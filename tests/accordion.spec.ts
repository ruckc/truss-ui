import { test, expect, coverageReport } from './fixtures';
import { wanted } from './helpers';

// Accordion: wrapped titles (truss-ui#129) and the native <details> mode (truss-ui#127).

if (wanted('Accordion')) {
	for (const native of [false, true]) {
		test.describe(`Accordion header with wrapped titles (${native ? 'native' : 'button'})`, () => {
			test('at 390px a two- and a three-line title grow the header: no squeezed lines, no overlap, chevron on the first line', async ({ h }) => {
				await h.page.setViewportSize({ width: 390, height: 900 });
				await h.mount('Accordion', { longTitles: true, native, multiple: true, open: [] }, { width: 340 });
				const m = await h.page.evaluate(() => {
					const heads = [...document.querySelectorAll<HTMLElement>('#stage .hd')];
					return heads.map((hd) => {
						const t = hd.querySelector<HTMLElement>('.t')!;
						const lh = parseFloat(getComputedStyle(hd).lineHeight);
						const r = hd.getBoundingClientRect();
						const svg = hd.querySelector('svg')!.getBoundingClientRect();
						const item = hd.closest('.item')!.getBoundingClientRect();
						return { top: r.top, bottom: r.bottom, h: r.height, lines: Math.round(t.getBoundingClientRect().height / lh), lh, textH: t.getBoundingClientRect().height, svgMid: svg.top + svg.height / 2 - r.top, itemTop: item.top, itemBottom: item.bottom, minH: parseFloat(getComputedStyle(hd).minHeight) };
					});
				});
				expect(m[0].lines).toBeGreaterThanOrEqual(2);
				expect(m[1].lines).toBeGreaterThanOrEqual(3);
				expect(m[2].lines).toBe(1);
				for (const x of m) {
					expect(x.h).toBeGreaterThanOrEqual(x.minH - 0.5);
					expect(x.h).toBeGreaterThanOrEqual(x.textH + 8); // padding above and below the lines
					// the chevron is centred on the first line, not on the whole header
					expect(Math.abs(x.svgMid - (x.h - x.textH) / 2 - x.lh / 2)).toBeLessThan(1.5);
				}
				// each header ends inside its own item, and the next item starts where this one ends
				for (let i = 0; i < 2; i++) {
					expect(m[i].bottom).toBeLessThanOrEqual(m[i].itemBottom + 0.5);
					expect(m[i + 1].itemTop).toBeGreaterThanOrEqual(m[i].itemBottom - 1.5);
					expect(m[i + 1].top).toBeGreaterThanOrEqual(m[i].bottom - 0.5);
				}
			});

			test('a one-line title keeps the minimum control height with the chevron centred', async ({ h }) => {
				await h.mount('Accordion', { native, open: [] });
				const r = await h.page.evaluate(() => {
					const hd = document.querySelector<HTMLElement>('#stage .hd')!;
					const b = hd.getBoundingClientRect(), s = hd.querySelector('svg')!.getBoundingClientRect();
					return { h: b.height, min: parseFloat(getComputedStyle(hd).minHeight), off: s.top + s.height / 2 - (b.top + b.height / 2) };
				});
				expect(r.h).toBeCloseTo(r.min, 0);
				expect(Math.abs(r.off)).toBeLessThan(1.5);
			});
		});

		test.describe(`Accordion title snippet (${native ? 'native' : 'button'})`, () => {
			test('a rich title replaces the string', async ({ h }) => {
				await h.mount('Accordion', { native, richTitle: true, open: [] });
				await expect(h.stage.getByTestId('rt-a')).toHaveText('Rich a');
				await expect(h.stage.getByText('Alpha')).toHaveCount(0);
			});
		});
	}

	test.describe('Accordion native mode', () => {
		test('renders details/summary; open ids set the open attribute and the open state is bindable both ways', async ({ h }) => {
			await h.mount('Accordion', { native: true, multiple: true, open: ['a'] });
			const det = h.stage.locator('details.item');
			await expect(det).toHaveCount(3);
			await expect(det.nth(0)).toHaveJSProperty('open', true);
			await expect(det.nth(1)).toHaveJSProperty('open', false);
			await h.stage.locator('summary').nth(1).click();
			await expect(det.nth(1)).toHaveJSProperty('open', true);
			await expect.poll(() => h.val('open')).toEqual(['a', 'b']);
			await h.stage.locator('summary').nth(0).click();
			await expect.poll(() => h.val('open')).toEqual(['b']);
			// programmatic update from the bound state reaches the DOM and does not fire ontoggle
			await h.set('open', ['c']);
			await h.settle(100);
			await expect(det.nth(2)).toHaveJSProperty('open', true);
			await expect(det.nth(1)).toHaveJSProperty('open', false);
			expect((await h.events('toggle')).map((e) => e.args)).toEqual([['b', true], ['a', false]]);
		});

		test('Space and Enter on the summary toggle; arrow keys move between summaries', async ({ h }) => {
			await h.mount('Accordion', { native: true, multiple: true, open: [] });
			const sm = h.stage.locator('summary');
			await sm.nth(0).focus();
			await h.page.keyboard.press('Enter');
			await expect(h.stage.locator('details').nth(0)).toHaveJSProperty('open', true);
			await h.page.keyboard.press('ArrowDown');
			await expect(sm.nth(1)).toBeFocused();
			await h.page.keyboard.press('Space');
			await expect.poll(() => h.val('open')).toEqual(['a', 'b']);
		});

		test('without multiple the items share a name and the browser keeps one open; state follows', async ({ h }) => {
			await h.mount('Accordion', { native: true, multiple: false, open: ['a'] });
			const det = h.stage.locator('details.item');
			const names = await det.evaluateAll((els) => els.map((e) => (e as HTMLDetailsElement).name));
			expect(names[0]).not.toBe('');
			expect(new Set(names).size).toBe(1);
			await h.stage.locator('summary').nth(2).click();
			await expect(det.nth(0)).toHaveJSProperty('open', false);
			await expect(det.nth(2)).toHaveJSProperty('open', true);
			await expect.poll(() => h.val('open')).toEqual(['c']);
			await h.stage.locator('summary').nth(1).click();
			await expect.poll(() => h.val('open')).toEqual(['b']);
			await expect(det.nth(2)).toHaveJSProperty('open', false);
			await expect(det.nth(1)).toHaveJSProperty('open', true);
			// closing the open item leaves nothing open
			await h.stage.locator('summary').nth(1).click();
			await expect.poll(() => h.val('open')).toEqual([]);
		});

		test('a custom name groups the items; with multiple no name is set and several stay open', async ({ h }) => {
			await h.mount('Accordion', { native: true, multiple: false, open: [], groupName: 'faq' });
			expect(await h.stage.locator('details.item').evaluateAll((els) => els.map((e) => (e as HTMLDetailsElement).name))).toEqual(['faq', 'faq', 'faq']);
			await h.mount('Accordion', { native: true, multiple: true, open: [] });
			expect(await h.stage.locator('details.item').evaluateAll((els) => els.map((e) => (e as HTMLDetailsElement).name))).toEqual(['', '', '']);
			await h.stage.locator('summary').nth(0).click();
			await h.stage.locator('summary').nth(1).click();
			await expect.poll(() => h.val('open')).toEqual(['a', 'b']);
		});

		for (const native of [false, true]) {
			test(`ArrowUp wraps, Home and End jump, other keys are left alone (${native ? 'native' : 'button'})`, async ({ h }) => {
				await h.mount('Accordion', { native, multiple: true, open: [] });
				const hd = h.stage.locator(native ? 'summary' : 'button.hd');
				await hd.nth(0).focus();
				await h.page.keyboard.press('ArrowUp');
				await expect(hd.nth(2)).toBeFocused();
				await h.page.keyboard.press('ArrowUp');
				await expect(hd.nth(1)).toBeFocused();
				await h.page.keyboard.press('Home');
				await expect(hd.nth(0)).toBeFocused();
				await h.page.keyboard.press('End');
				await expect(hd.nth(2)).toBeFocused();
				await h.page.keyboard.press('ArrowDown');
				await expect(hd.nth(0)).toBeFocused();
				await h.page.keyboard.press('PageDown');
				await expect(hd.nth(0)).toBeFocused();
			});
		}

		test('a disabled item cannot be opened by click or keyboard and is skipped by arrow keys', async ({ h }) => {
			await h.mount('Accordion', { native: true, multiple: true, open: [], disabledItem: true });
			const sm = h.stage.locator('summary');
			await expect(sm.nth(1)).toHaveAttribute('aria-disabled', 'true');
			await expect(sm.nth(1)).toHaveAttribute('tabindex', '-1');
			await sm.nth(1).click({ force: true });
			await expect(h.stage.locator('details').nth(1)).toHaveJSProperty('open', false);
			await sm.nth(0).focus();
			await h.page.keyboard.press('ArrowDown');
			await expect(sm.nth(2)).toBeFocused();
			await sm.nth(2).click();
			await expect.poll(() => h.val('open')).toEqual(['c']);
		});

		test('without an open binding the component keeps its own state', async ({ h }) => {
			await h.mount('Accordion', { native: true, multiple: true, unbound: true });
			await h.stage.locator('summary').nth(0).click();
			await expect(h.stage.locator('details').nth(0)).toHaveJSProperty('open', true);
		});

		test('ontoggle also fires for the button mode', async ({ h }) => {
			await h.mount('Accordion', { withToggle: true, multiple: false, open: [] });
			await h.stage.getByRole('button', { name: 'Alpha' }).click();
			await h.stage.getByRole('button', { name: 'Charlie' }).click();
			expect((await h.events('toggle')).map((e) => e.args)).toEqual([['a', true], ['c', true]]);
		});

		test('closed content stays in the DOM and find-in-page reveals it (hidden=until-found)', async ({ h }) => {
			await h.mount('Accordion', { native: true, multiple: true, open: [] });
			const det = h.stage.locator('details').nth(2);
			// closed content is rendered (so it is findable), not removed or inert
			await expect(h.stage.getByTestId('body-c')).toHaveCount(1);
			await expect(det).toHaveJSProperty('open', false);
			// the structure find-in-page relies on: a real <details> whose closed content is neither inert nor removed
			expect(await det.evaluate((e) => e.tagName)).toBe('DETAILS');
			expect(await h.stage.getByTestId('body-c').evaluate((e) => !e.closest('[inert]'))).toBe(true);
			// script-driven find does not always run the browser's reveal step; when it does, the open state must follow
			const found = await h.page.evaluate(() => (window as any).find('Body c', false, false, true));
			const revealed = found && (await det.evaluate((e: HTMLDetailsElement) => new Promise<boolean>((r) => { if (e.open) r(true); else { e.addEventListener('toggle', () => r(true), { once: true }); setTimeout(() => r(false), 500); } })));
			if (revealed) await expect.poll(() => h.val('open')).toEqual(['c']);
		});

		test('the open chevron is rotated and reduced motion switches the height transition off', async ({ h }) => {
			await h.page.emulateMedia({ reducedMotion: 'reduce' });
			await h.mount('Accordion', { native: true, multiple: true, open: ['a'] });
			const r = await h.page.evaluate(() => {
				const d = document.querySelector<HTMLDetailsElement>('#stage details')!;
				const t = getComputedStyle(d.querySelector('summary svg')!).transform;
				const slot = parseFloat(getComputedStyle(d, '::details-content').transitionDuration || '0');
				return { t, slot };
			});
			expect(r.t).not.toBe('none');
			expect(r.slot).toBeLessThan(0.001);
			await h.page.emulateMedia({ reducedMotion: 'no-preference' });
		});
	});

	test.describe('Accordion native mode without JavaScript', () => {
		test('the prerendered page ships <details>; with scripting off the open item shows its answer and a closed one opens by click', async ({ browser, baseURL }) => {
			const ctx = await browser.newContext({ javaScriptEnabled: false, baseURL: baseURL! });
			const page = await ctx.newPage();
			await page.goto('/layout');
			const acc = page.getByTestId('native-acc');
			const det = acc.locator('details');
			await expect(det).toHaveCount(2);
			// the attribute, not the `open` property: with scripting off Firefox evaluates nothing in the page, Playwright's reads included
			await expect(det.nth(0)).toHaveAttribute('open', '');
			await expect(acc.getByText('Answer for q1')).toBeVisible();
			await expect(acc.getByText('Answer for q2')).toBeHidden();
			await acc.locator('summary').nth(1).click(); // native toggle, no script involved
			await expect(acc.getByText('Answer for q2')).toBeVisible();
			await ctx.close();
		});
	});

	// truss-ui#130: items a visitor opens natively before the scripts arrive must survive hydration.
	test.describe('Accordion native mode opened before hydration', () => {
		const BASE = `http://localhost:${process.env.PW_PORT ?? 5199}`;
		async function early(browser: import('@playwright/test').Browser) {
			const ctx = await browser.newContext({ baseURL: BASE });
			const page = await ctx.newPage();
			const cover = process.env.COVERAGE === '1';
			if (cover) await page.coverage.startJSCoverage({ resetOnNavigation: false });
			let release!: () => void;
			const gate = new Promise<void>((r) => (release = r));
			await page.route('**/*', async (route) => {
				if (route.request().resourceType() === 'script') await gate;
				await route.continue();
			});
			await page.goto('/__ssr', { waitUntil: 'commit' });
			await page.locator('[data-testid="acc-bound"] details').first().waitFor({ state: 'attached' });
			const hydrated = async () => { release(); await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' }); };
			const done = async () => {
				if (cover) {
					const mcr = coverageReport(`acc-early-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
					await mcr.add(await page.coverage.stopJSCoverage());
					await mcr.generate();
				}
				await ctx.close();
			};
			return { ctx: { close: done }, page, hydrated };
		}
		const openState = (page: import('@playwright/test').Page, id: string) => page.locator(`[data-testid="${id}"] details`).evaluateAll((d) => d.map((e) => (e as HTMLDetailsElement).open));

		test('a bound open and ontoggle adopt the items opened before hydration', async ({ browser }) => {
			const { ctx, page, hydrated } = await early(browser);
			try {
				const sums = page.locator('[data-testid="acc-bound"] summary');
				await sums.nth(0).click();
				await sums.nth(2).click();
				expect(await openState(page, 'acc-bound')).toEqual([true, false, true, false]);
				await hydrated();
				expect(await openState(page, 'acc-bound')).toEqual([true, false, true, false]);
				await expect(page.getByTestId('acc-bound-val')).toHaveText('a,c');
				await expect(page.getByTestId('acc-log')).toHaveText('a:true c:true');
				await sums.nth(1).click(); // still interactive afterwards
				await expect(page.getByTestId('acc-bound-val')).toHaveText('a,c,b');
			} finally { await ctx.close(); }
		});

		test('an unbound accordion keeps the items opened before hydration', async ({ browser }) => {
			const { ctx, page, hydrated } = await early(browser);
			try {
				const sums = page.locator('[data-testid="acc-unbound"] summary');
				await sums.nth(1).click();
				await sums.nth(3).click();
				await hydrated();
				expect(await openState(page, 'acc-unbound')).toEqual([false, true, false, true]);
				await sums.nth(1).click();
				expect(await openState(page, 'acc-unbound')).toEqual([false, false, false, true]);
			} finally { await ctx.close(); }
		});

		test('exclusive mode prefers the item the visitor opened over the initial open', async ({ browser }) => {
			const { ctx, page, hydrated } = await early(browser);
			try {
				expect(await openState(page, 'acc-excl')).toEqual([true, false, false, false]);
				await page.locator('[data-testid="acc-excl"] summary').nth(2).click();
				expect(await openState(page, 'acc-excl')).toEqual([false, false, true, false]);
				await hydrated();
				expect(await openState(page, 'acc-excl')).toEqual([false, false, true, false]);
				await expect(page.getByTestId('acc-excl-val')).toHaveText('c');
			} finally { await ctx.close(); }
		});

		test('untouched items stay as rendered and fire no ontoggle', async ({ browser }) => {
			const { ctx, page, hydrated } = await early(browser);
			try {
				await hydrated();
				expect(await openState(page, 'acc-excl')).toEqual([true, false, false, false]);
				await expect(page.getByTestId('acc-log')).toHaveText('');
			} finally { await ctx.close(); }
		});
	});
}
