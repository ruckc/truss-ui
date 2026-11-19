import { test, expect } from './fixtures';

// #243: the narrow relative time (helper and component) and the ChatSessions time.
const NOW = Date.UTC(2026, 10, 17, 9, 30);
const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const rel = (h: any, ago: number, locale = 'en-US') => h.lib('relativeTimeMod.relativeTime', NOW - ago, { now: NOW, locale, style: 'narrow' });

test.describe('relativeTime narrow', () => {
	test('each unit boundary, truncated toward zero', async ({ h }) => {
		const cases: [number, string][] = [
			[0, 'now'], [59_999, 'now'], [MIN, '1m'], [59 * MIN + 59_000, '59m'], [HOUR, '1h'], [23 * HOUR + 59 * MIN, '23h'],
			[DAY, '1d'], [6 * DAY + 23 * HOUR, '6d'], [7 * DAY, '1w'], [29 * DAY, '4w'], [30 * DAY, '1mo'], [90 * DAY, '3mo'], [364 * DAY, '12mo'], [365 * DAY, '1y'], [800 * DAY, '2y']
		];
		for (const [ago, text] of cases) expect(await rel(h, ago), `${ago}`).toBe(text);
	});
	test('the future reads the same as the past, and "now" under a minute either way', async ({ h }) => {
		expect(await rel(h, -5 * MIN)).toBe('5m');
		expect(await rel(h, -3 * DAY)).toBe('3d');
		expect(await rel(h, -30_000)).toBe('now');
	});
	test('locales use their own narrow units and "now"; a month that collides with minutes becomes mo', async ({ h }) => {
		expect(await rel(h, 10_000, 'de')).toBe('jetzt');
		expect(await rel(h, 60 * DAY, 'en')).toBe('2mo');
		expect(await rel(h, 5 * MIN, 'fr')).toBe('5min');
		expect(await rel(h, 60 * DAY, 'fr')).toBe('2m.');
	});
	test('an invalid date is empty, the default style is unchanged', async ({ h }) => {
		expect(await h.lib('relativeTimeMod.relativeTime', 'nope', { style: 'narrow' })).toBe('');
		expect(await h.lib('relativeTimeMod.relativeTime', NOW - 3 * DAY, { now: NOW, locale: 'en-US' })).toBe('3 days ago');
	});
	test('relativeRefresh waits for the minute in the narrow style', async ({ h }) => {
		expect(await h.lib('relativeTimeMod.relativeRefresh', NOW - 10_000, NOW)).toBe(1000);
		expect(await h.lib('relativeTimeMod.relativeRefresh', NOW - 10_000, NOW, 'narrow')).toBe(50_050);
		expect(await h.lib('relativeTimeMod.relativeRefresh', NOW - 10 * MIN, NOW, 'narrow')).toBe(30_000);
	});
});

test.describe('RelativeTime style="narrow"', () => {
	test('shows the compact text while the title is still the absolute time', async ({ h }) => {
		await h.mount('RelativeTime', { now: true, nowAt: Date.UTC(2026, 0, 1, 9, 35) }, { props: { format: 'narrow' } });
		const t = h.page.locator('time');
		await expect(t).toHaveText('5m');
		await expect(t).toHaveAttribute('datetime', '2026-01-01T09:30:00.000Z');
		const expected = await h.page.evaluate((v: number) => new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).format(v), Date.UTC(2026, 0, 1, 9, 30));
		await expect(t).toHaveAttribute('title', expected);
	});
	test('an inline style still reaches the time element', async ({ h }) => {
		await h.mount('RelativeTime', { now: true }, { props: { format: 'narrow', style: 'color: rgb(255, 0, 0)' } });
		await expect(h.page.locator('time')).toHaveCSS('color', 'rgb(255, 0, 0)');
	});
	test('a future value and a locale', async ({ h }) => {
		await h.mount('RelativeTime', { now: true, nowAt: Date.UTC(2025, 11, 30, 9, 30) }, { props: { format: 'narrow' } });
		await expect(h.page.locator('time')).toHaveText('2d');
		await h.mount('RelativeTime', { now: true, nowAt: Date.UTC(2026, 0, 1, 9, 30, 10), locale: 'de' }, { props: { format: 'narrow' } });
		await expect(h.page.locator('time')).toHaveText('jetzt');
	});
	test('without now it becomes the narrow text once mounted, and live moves on from "now"', async ({ h }) => {
		await h.mount('RelativeTime', { now: false, live: true, value: Date.now() - 59_000 }, { props: { format: 'narrow' } });
		await expect(h.page.locator('time')).toHaveText('1m', { timeout: 8000 });
	});
});

test.describe('ChatSessions time', () => {
	const row = (h: any, title: string) => h.stage.getByTestId('sessions').locator('li', { hasText: title });
	test('is a narrow time right-aligned on the title line, apart from the meta line', async ({ h }) => {
		await h.mount('ChatSessions', { archived: true, empty: false, titleRow: true, timed: true });
		const a = row(h, 'Fix the login bug');
		await expect(a.locator('time')).toHaveText('5m');
		await expect(a.locator('.meta')).toHaveText('2 hours ago');
		const box = async (s: string) => (await a.locator(s).boundingBox())!;
		const title = await box('.title'), time = await box('time'), meta = await box('.meta'), pick = await box('.pick');
		expect(Math.abs(title.y - time.y)).toBeLessThan(8);
		expect(meta.y).toBeGreaterThanOrEqual(time.y + time.height - 1);
		expect(pick.x + pick.width - (time.x + time.width)).toBeLessThan(12);
		expect(time.x).toBeGreaterThan(title.x + 40);
		await expect(row(h, 'Old experiment').locator('time')).toHaveCount(0);
		expect(await h.audit()).toEqual([]);
	});
	test('updates live', async ({ h }) => {
		await h.mount('ChatSessions', { archived: true, empty: false, titleRow: true, timed: true });
		await expect(row(h, 'Plan the release').locator('time')).toHaveText('1m', { timeout: 8000 });
	});
});
