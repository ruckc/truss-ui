import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

if (wanted('Textarea'))
	test.describe('Textarea mono and rows', () => {
		const ta = (h: Harness) => h.stage.locator('textarea');
		const base = { label: false, hint: false, error: false, autosize: false, rows: 3, mono: false, minRows: 'none', maxRows: 'none', disabled: false, value: '' };
		const height = (h: Harness) => ta(h).evaluate((e) => e.getBoundingClientRect().height);
		const lineH = (h: Harness) => ta(h).evaluate((e) => parseFloat(getComputedStyle(e).lineHeight));
		const long = Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n');

		test('mono uses the monospace font and sets the text attributes; rest attributes override them', async ({ h }) => {
			await h.mount('Textarea', base);
			expect(await ta(h).evaluate((e) => getComputedStyle(e).fontFamily)).not.toMatch(/mono/i);
			for (const a of ['spellcheck', 'autocorrect', 'autocapitalize']) expect(await ta(h).getAttribute(a)).toBeNull();
			await h.mount('Textarea', { ...base, mono: true });
			expect(await ta(h).evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/mono/i);
			expect(await ta(h).getAttribute('spellcheck')).toBe('false');
			expect(await ta(h).getAttribute('autocorrect')).toBe('off');
			expect(await ta(h).getAttribute('autocapitalize')).toBe('off');
			expect(await ta(h).evaluate((e) => getComputedStyle(e).fontSize)).toBe('12px');
			await h.mount('Textarea', { ...base, mono: true }, { props: { spellcheck: true, autocorrect: 'on', autocapitalize: 'words' } });
			expect(await ta(h).getAttribute('spellcheck')).toBe('true');
			expect(await ta(h).getAttribute('autocorrect')).toBe('on');
			expect(await ta(h).getAttribute('autocapitalize')).toBe('words');
		});

		test('mono text is at least 16px on a coarse pointer', async ({ browser }) => {
			const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 500, height: 700 } });
			const page = await ctx.newPage();
			await page.goto(`http://localhost:${process.env.PW_PORT ?? 5199}/__harness`);
			await page.locator('#stage[data-ready="true"]').waitFor();
			await page.evaluate(([c]) => (window as any).__h.mount('Textarea', c, {}), [{ ...base, mono: true }] as const);
			const s = await page.locator('#stage textarea').evaluate((e) => ({ f: getComputedStyle(e).fontFamily, px: parseFloat(getComputedStyle(e).fontSize) }));
			expect(s.f).toMatch(/mono/i);
			expect(s.px).toBeGreaterThanOrEqual(16);
			await ctx.close();
		});

		for (const density of ['compact', 'default', 'comfortable'])
			for (const mono of [false, true])
				test(`autosize starts at minRows, grows, then caps at maxRows and scrolls (${density}, mono=${mono})`, async ({ h }) => {
					await h.page.evaluate((d) => document.documentElement.setAttribute('data-density', d), density);
					await h.mount('Textarea', { ...base, autosize: true, mono, minRows: 2, maxRows: 5, value: 'short' });
					const lh = await lineH(h);
					expect(await height(h)).toBeCloseTo(2 * lh, 0);
					await ta(h).fill('a\nb\nc\nd');
					await expect.poll(() => height(h)).toBeCloseTo(4 * lh, 0);
					await ta(h).fill(long);
					await expect.poll(() => height(h)).toBeCloseTo(5 * lh, 0);
					expect(await ta(h).evaluate((e) => ({ o: getComputedStyle(e).overflowY, s: e.scrollHeight > e.clientHeight }))).toEqual({ o: 'auto', s: true });
					await ta(h).fill('x');
					await expect.poll(() => height(h)).toBeCloseTo(2 * lh, 0);
					expect(await ta(h).evaluate((e) => getComputedStyle(e).overflowY)).toBe('hidden');
					await h.page.evaluate(() => document.documentElement.removeAttribute('data-density'));
				});

		test('autosize defaults minRows to rows and has no cap without maxRows; a border is counted', async ({ h }) => {
			await h.mount('Textarea', { ...base, autosize: true, rows: 3 }, { props: { style: 'border: 3px solid red' } });
			const lh = await lineH(h);
			expect(await height(h)).toBeCloseTo(3 * lh + 6, 0);
			await ta(h).fill(long);
			await expect.poll(() => height(h)).toBeGreaterThan(20 * lh);
		});

		test('minRows without autosize sets rows', async ({ h }) => {
			await h.mount('Textarea', { ...base, minRows: 6 });
			expect(await ta(h).getAttribute('rows')).toBe('6');
			await h.mount('Textarea', { ...base, rows: 4 });
			expect(await ta(h).getAttribute('rows')).toBe('4');
		});
	});
