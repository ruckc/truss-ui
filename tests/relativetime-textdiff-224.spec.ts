import { test, expect } from './fixtures';
import { contrast, type RGB } from '../src/lib/color';

// #224: RelativeTime (text, datetime, title) and TextDiff (ins and del, cues, light and dark).
const T = Date.UTC(2026, 0, 1, 9, 30);
const rgb = (s: string): RGB => { const m = s.match(/[\d.]+/g)!.map(Number); return { r: m[0], g: m[1], b: m[2] }; };

test.describe('RelativeTime', () => {
	test('shows the relative text with datetime and the absolute localised time as the title', async ({ h }) => {
		await h.mount('RelativeTime', { numeric: 'auto', live: false, now: true });
		const t = h.page.locator('time');
		await expect(t).toHaveText('3 days ago');
		await expect(t).toHaveAttribute('datetime', '2026-01-01T09:30:00.000Z');
		const expected = await h.page.evaluate((v) => new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(v), T);
		await expect(t).toHaveAttribute('title', expected);
		expect(await h.audit()).toEqual([]);
	});
	test('numeric always, a locale and the future', async ({ h }) => {
		await h.mount('RelativeTime', { numeric: 'always', now: true, value: Date.UTC(2026, 0, 3, 9, 30) });
		await expect(h.page.locator('time')).toHaveText('1 day ago');
		await h.mount('RelativeTime', { now: true, nowAt: Date.UTC(2025, 11, 30, 9, 30), locale: 'de' });
		await expect(h.page.locator('time')).toHaveText('übermorgen');
	});
	test('without now the text becomes relative once mounted, from the real clock', async ({ h }) => {
		await h.mount('RelativeTime', { now: false, value: Date.now() - 2 * 3600_000 });
		await expect(h.page.locator('time')).toHaveText('2 hours ago');
	});
	test('live ticks forward on its own', async ({ h }) => {
		await h.mount('RelativeTime', { now: false, live: true, value: Date.now() - 1000 });
		await expect(h.page.locator('time')).toHaveText(/^(1|2|3) seconds? ago$|^now$/);
		await expect(h.page.locator('time')).toHaveText(/^[3-9] seconds ago$/, { timeout: 8000 });
	});
});

for (const theme of ['light', 'dark'] as const)
	test.describe(`TextDiff (${theme})`, () => {
		test('renders ins and del with cues, and their text reads at 4.5:1', async ({ h }) => {
			await h.theme(theme);
			await h.mount('TextDiff', { source: 'strings', identical: false });
			const root = h.page.locator('.tr-text-diff');
			await expect(root.locator('del')).toHaveText(['quick', 'fox']);
			await expect(root.locator('ins')).toHaveText(['slow', 'dog']);
			await expect(root).toContainText('inserted:');
			await expect(root).toContainText('deleted:');
			for (const tag of ['ins', 'del']) {
				const s = await root.locator(tag).first().evaluate((e) => { const c = getComputedStyle(e); return { fg: c.color, bg: c.backgroundColor, deco: c.textDecorationLine }; });
				expect(contrast(rgb(s.fg), rgb(s.bg)), tag).toBeGreaterThanOrEqual(4.5);
				expect(s.deco, tag).toBe(tag === 'ins' ? 'underline' : 'line-through');
			}
			expect(await h.audit()).toEqual([]);
		});
	});

test.describe('TextDiff content', () => {
	test('tokens render as given, and identical text has no ins or del', async ({ h }) => {
		await h.mount('TextDiff', { source: 'tokens' });
		const root = h.page.locator('.tr-text-diff');
		await expect(root.locator('del')).toHaveText('quick');
		await expect(root.locator('ins')).toHaveText('slow');
		await h.mount('TextDiff', { source: 'strings', identical: true });
		await expect(h.page.locator('.tr-text-diff ins, .tr-text-diff del')).toHaveCount(0);
		await expect(h.page.locator('.tr-text-diff')).toHaveText('the quick brown fox');
	});
	test('markup in the text is shown as text', async ({ h }) => {
		await h.mount('TextDiff', { source: 'strings', rest: { old: 'a <b>x</b>', new: 'a <i>y</i>' } });
		await expect(h.page.locator('.tr-text-diff b, .tr-text-diff i')).toHaveCount(0);
		await expect(h.page.locator('.tr-text-diff')).toContainText('<i>y</i>');
	});
});
