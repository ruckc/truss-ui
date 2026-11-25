import { test, expect } from './fixtures';

// #262 Breadcrumbs labels, #260 Text wrap="anywhere", #261 urlState with a shallow-navigation writer.

test.describe('Breadcrumbs labels (#262)', () => {
	test('default English names', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 7, max: 3, hrefs: true });
		const nav = h.stage.getByRole('navigation', { name: 'Breadcrumb' });
		await expect(nav.getByRole('button', { name: 'Show hidden path' })).toHaveCount(1);
	});

	test('label and moreLabel replace the built-in names', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 7, max: 3, hrefs: true, labels: true });
		const nav = h.stage.getByRole('navigation', { name: 'Fil d’Ariane' });
		await expect(nav).toHaveCount(1);
		await expect(nav.getByRole('button', { name: 'Afficher le chemin' })).toHaveCount(1);
		await expect(h.stage.getByRole('navigation', { name: 'Breadcrumb' })).toHaveCount(0);
		await expect(h.stage.getByRole('button', { name: 'Show hidden path' })).toHaveCount(0);
	});
});

test.describe('Text wrap (#260)', () => {
	test('a long token overflows by default and wraps inside a 390px stage with wrap="anywhere"', async ({ h }) => {
		await h.mount('Text', { as: 'p', mono: true, token: true, wrap: 'normal' }, { width: 390 });
		const t = h.stage.locator('.tx');
		await expect(t).not.toHaveAttribute('data-wrap', /.*/);
		expect(await t.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);

		await h.mount('Text', { as: 'p', mono: true, token: true, wrap: 'anywhere' }, { width: 390 });
		await expect(t).toHaveAttribute('data-wrap', 'anywhere');
		expect(await t.evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/mono/i);
		expect(await t.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
		expect(await t.evaluate((e) => e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).lineHeight) * 1.5)).toBe(true);
		expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
	});
});

test('urlState works with a shallow-navigation style writer', async ({ h }) => {
	const out = await h.page.evaluate(async () => {
		const { urlState } = (window as any).__h.lib.urlStateMod;
		const before = location.pathname + location.search;
		const calls: any[] = [];
		// stands in for `goto(url, { replace: true, shallow: true })`: updates the URL and returns a promise
		const nav = async (u: URL, o: any) => { calls.push({ search: u.search, o }); history.replaceState(history.state, '', u); };
		const s = urlState({ q: '', page: 1 }, { debounce: 0, replace: (u: URL) => { void nav(u, { replace: true, shallow: true }); } });
		s.set({ q: 'a' });
		s.set({ page: 2 });
		const after = location.search;
		history.replaceState(history.state, '', before);
		return { calls, after };
	});
	h.warnings.length = 0;
	expect(out.after).toBe('?q=a&page=2');
	expect(out.calls.map((c: any) => c.search)).toEqual(['?q=a', '?q=a&page=2']);
	expect(out.calls[0].o).toEqual({ replace: true, shallow: true });
});
