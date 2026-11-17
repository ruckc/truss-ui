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

// the pure helpers, called through the harness lib
const NOW = Date.UTC(2026, 10, 17, 12, 0, 0);
const rt = (h: any, secondsAgo: number, o: Record<string, unknown> = {}) => h.lib('relativeTimeMod.relativeTime', NOW - secondsAgo * 1000, { now: NOW, locale: 'en-US', ...o });
test.describe('relativeTime helpers', () => {
	test('every unit, past and future, and the numeric option', async ({ h }) => {
		const D = 86400;
		const cases: [number, string][] = [[0, 'now'], [5, '5 seconds ago'], [-5, 'in 5 seconds'], [60, '1 minute ago'], [-600, 'in 10 minutes'], [3 * 3600, '3 hours ago'], [-2 * 3600, 'in 2 hours'], [3 * D, '3 days ago'], [-3 * D, 'in 3 days'], [14 * D, '2 weeks ago'], [-21 * D, 'in 3 weeks'], [60 * D, '2 months ago'], [-90 * D, 'in 3 months'], [800 * D, '2 years ago'], [-800 * D, 'in 2 years']];
		for (const [s, text] of cases) expect(await rt(h, s), String(s)).toBe(text);
		expect(await rt(h, D)).toBe('yesterday');
		expect(await rt(h, D, { numeric: 'always' })).toBe('1 day ago');
		expect(await rt(h, 0, { numeric: 'always' })).toBe('in 0 seconds');
		expect(await rt(h, 3 * D, { locale: 'fr' })).toBe('il y a 3 jours');
	});
	test('value kinds, invalid input and the default clock', async ({ h }) => {
		expect(await h.lib('relativeTimeMod.relativeTime', new Date(NOW - 300_000).toISOString(), { now: NOW, locale: 'en-US' })).toBe('5 minutes ago');
		expect(await h.lib('relativeTimeMod.relativeTime', 'nope')).toBe('');
		expect(await h.lib('relativeTimeMod.relativeTime', NOW, { now: 'nope' })).toBe('');
		expect(await h.lib('relativeTimeMod.relativeTime', NOW - 1000, { now: NOW })).toBeTruthy();
		expect(await h.page.evaluate(() => (window as any).__h.lib.relativeTimeMod.relativeTime(new Date(Date.now() - 3 * 3600_000), { locale: 'en-US' }))).toBe('3 hours ago');
		expect(await h.page.evaluate(() => (window as any).__h.lib.relativeTimeMod.relativeTime(Date.now() - 3 * 3600_000, { now: new Date(Date.now()), locale: 'en-US' }))).toBe('3 hours ago');
		expect(await h.page.evaluate(() => (window as any).__h.lib.relativeTimeMod.timeOf(null))).toBeNaN();
		expect(await h.lib('relativeTimeMod.timeOf', 5)).toBe(5);
	});
	test('absoluteTime and relativeRefresh', async ({ h }) => {
		expect(await h.lib('relativeTimeMod.absoluteTime', NOW, undefined, true)).toBe('Nov 17, 2026, 12:00 PM UTC');
		expect(await h.lib('relativeTimeMod.absoluteTime', NOW, 'de', true)).toContain('2026');
		expect(await h.lib('relativeTimeMod.absoluteTime', NOW, 'en-US')).toContain('2026');
		expect(await h.lib('relativeTimeMod.absoluteTime', 'x')).toBe('');
		for (const [s, ms] of [[10, 1000], [600, 30_000], [7200, 60_000], [3 * 86400, 3_600_000]]) expect(await h.lib('relativeTimeMod.relativeRefresh', NOW - s * 1000, NOW)).toBe(ms);
		expect(await h.lib('relativeTimeMod.relativeRefresh', Date.now() - 10_000)).toBe(1000);
	});
	test('diffWords: identical, empty, all new, all gone, replaced, null and rejoining', async ({ h }) => {
		const d = (a: string | null, b: string | null) => h.lib('diffWordsMod.diffWords', a, b);
		expect(await d('a b', 'a b')).toEqual([{ type: 'eq', text: 'a b' }]);
		expect(await d('', '')).toEqual([]);
		expect(await d(null, null)).toEqual([]);
		expect(await d('', 'new text')).toEqual([{ type: 'ins', text: 'new text' }]);
		expect(await d('old text', '')).toEqual([{ type: 'del', text: 'old text' }]);
		expect(await d('hello world', 'hello there')).toEqual([{ type: 'eq', text: 'hello ' }, { type: 'del', text: 'world' }, { type: 'ins', text: 'there' }]);
		expect(await d('the big cat', 'the cat')).toEqual([{ type: 'eq', text: 'the ' }, { type: 'del', text: 'big ' }, { type: 'eq', text: 'cat' }]);
		expect(await d('the cat', 'the big cat')).toEqual([{ type: 'eq', text: 'the ' }, { type: 'ins', text: 'big ' }, { type: 'eq', text: 'cat' }]);
		for (const [a, b] of [['a b  c\nd', 'b c d e'], ['one two three four', 'four three two one']]) {
			const t = (await d(a, b)) as { type: string; text: string }[];
			expect(t.filter((x) => x.type !== 'ins').map((x) => x.text).join('')).toBe(a);
			expect(t.filter((x) => x.type !== 'del').map((x) => x.text).join('')).toBe(b);
		}
	});
});

test.describe('RelativeTime component branches', () => {
	test('an invalid value renders an empty time; a caller title and class are kept', async ({ h }) => {
		await h.mount('RelativeTime', { now: true, rest: { title: 'mine', class: 'k' } });
		await expect(h.page.locator('time')).toHaveAttribute('title', 'mine');
		await expect(h.page.locator('time')).toHaveClass('k');
		await h.mount('RelativeTime', { now: true, value: 'garbage' });
		const t = h.page.locator('time');
		await expect(t).toHaveText('');
		await expect(t).not.toHaveAttribute('datetime', /.*/);
		await expect(t).not.toHaveAttribute('title', /.*/);
	});
	test('live with now lets the clock take over, and tears down when the stage is cleared', async ({ h }) => {
		await h.mount('RelativeTime', { now: true, live: true, value: Date.now() - 3 * 3600_000 });
		await expect(h.page.locator('time')).toHaveText('3 hours ago');
		await h.clear();
		await expect(h.page.locator('time')).toHaveCount(0);
	});
});

test.describe('TextDiff component branches', () => {
	test('re-renders in place when old and new change', async ({ h }) => {
		await h.mount('TextDiff', { source: 'strings' }, { bind: ['old', 'new'] });
		const r = h.page.locator('.tr-text-diff');
		await expect(r.locator('ins')).toHaveCount(2);
		await h.set('new', 'the quick brown fox jumps');
		await expect(r.locator('ins')).toHaveCount(1);
		await expect(r.locator('del')).toHaveCount(0);
		await h.set('old', 'x');
		await h.set('new', 'x');
		await expect(r.locator('ins, del')).toHaveCount(0);
	});
	test('no props is an empty diff, and class and attributes reach the root', async ({ h }) => {
		await h.mount('TextDiff', { source: 'empty', rest: { class: 'k', 'data-x': 'y' } });
		const r = h.page.locator('.tr-text-diff');
		await expect(r).toHaveText('');
		await expect(r).toHaveClass(/k/);
		await expect(r).toHaveAttribute('data-x', 'y');
	});
});
