import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── MenuItem.time (#246)
if (wanted('Menu'))
	test.describe('MenuItem time', () => {
		const menu = (h: Harness) => h.page.getByRole('menu', { name: 'Chats' });
		const open = async (h: Harness) => { await h.mount('MenuAction', { timed: true }); await h.stage.getByTestId('mb').click(); await expect(menu(h)).toBeVisible(); };
		const row = (h: Harness) => menu(h).getByRole('menuitem', { name: 'Budget review 3h ago', exact: true });

		test('renders a narrow time, right-aligned after meta and before the action, with the absolute time as its title', async ({ h }) => {
			await open(h);
			const t = row(h).locator('time[aria-hidden="true"]');
			await expect(t).toHaveText(/^(now|1m)$/, { timeout: 8000 });
			await expect(t).toHaveAttribute('title', /\d{4}/);
			const m = (await row(h).locator('.meta').boundingBox())!, b = (await t.boundingBox())!;
			const a = (await menu(h).getByRole('menuitem', { name: 'Archive, Budget review', exact: true }).boundingBox())!;
			expect(b.x).toBeGreaterThanOrEqual(m.x + m.width - 1);
			expect(b.x + b.width).toBeLessThanOrEqual(a.x);
			expect(await h.audit()).toEqual([]);
		});

		test('is announced in the description as the long relative text, not in the name', async ({ h }) => {
			await open(h);
			await expect(row(h)).toHaveAccessibleDescription(/(minute|second)/, { timeout: 8000 });
			await expect(row(h)).toHaveAccessibleName('Budget review 3h ago');
		});

		test('ticks live without widening the row', async ({ h }) => {
			await open(h);
			const t = row(h).locator('time[aria-hidden="true"]');
			await expect(t).toHaveText('now', { timeout: 8000 });
			const w = (await row(h).boundingBox())!.width, tw = (await t.boundingBox())!.width;
			await expect(t).toHaveText('1m', { timeout: 8000 });
			expect((await row(h).boundingBox())!.width).toBe(w);
			expect(Math.abs((await t.boundingBox())!.width - tw)).toBeLessThan(1);
		});

		test('a row without time has none, and ContextMenu rows show it too', async ({ h }) => {
			await h.mount('MenuAction', { timed: true });
			await expect(h.stage.getByTestId('plain').locator('time')).toHaveCount(0);
			await h.stage.getByTestId('ctx-target').click({ button: 'right' });
			await expect(menu(h).locator('time[aria-hidden="true"]').first()).toBeVisible();
		});
	});

test('server-rendered, the time is the absolute UTC text without JavaScript, in order with meta and shortcut', async ({ browser }) => {
	const ctx = await browser.newContext({ baseURL: `http://localhost:${process.env.PW_PORT ?? 5199}`, javaScriptEnabled: false });
	try {
		const page = await ctx.newPage();
		await page.goto('/__ssr-menutime');
		const t = page.locator('time[aria-hidden="true"]');
		await expect(t).toHaveText(/Jan 1, 2026/);
		await expect(t).toHaveAttribute('datetime', '2026-01-01T09:30:00.000Z');
		const m = (await page.locator('.meta').boundingBox())!, b = (await t.boundingBox())!, k = (await page.locator('.tr-kbd').boundingBox())!;
		expect(b.x).toBeGreaterThanOrEqual(m.x + m.width - 1);
		expect(k.x).toBeGreaterThanOrEqual(b.x + b.width - 1);
	} finally { await ctx.close(); }
});
