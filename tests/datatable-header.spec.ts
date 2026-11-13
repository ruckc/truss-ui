import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── DataTable: Column.icon / iconLabel and the header snippet (#180)
const headH = (T: Locator) => T.locator('thead tr').first().evaluate((el) => el.getBoundingClientRect().height);

if (wanted('DataTableHeader'))
	test.describe('DataTable header icon and snippet', () => {
		test('icon keeps the header single-line; headerExtra does not', async ({ h }) => {
			await h.mount('DataTableHeader', { mode: 'plain' });
			const plain = await headH(h.stage);
			await h.mount('DataTableHeader', { mode: 'icons' });
			const T = h.stage;
			expect(await headH(T)).toBe(plain);
			const th = T.getByRole('columnheader', { name: 'Name' });
			const [ib, lb] = await Promise.all([th.locator('.hico').boundingBox(), th.locator('button.head').boundingBox()]);
			expect(ib!.y).toBeGreaterThanOrEqual(lb!.y - 1);
			expect(ib!.y + ib!.height).toBeLessThanOrEqual(lb!.y + lb!.height + 1);
			await h.mount('DataTableHeader', { mode: 'extra' });
			expect(await headH(h.stage)).toBeGreaterThan(plain);
		});

		test('a11y: icon is decorative, iconLabel is a description and the name is unchanged', async ({ h }) => {
			await h.mount('DataTableHeader', { mode: 'icons' });
			const T = h.stage;
			await expect(T.locator('th .hico').first()).toHaveAttribute('aria-hidden', 'true');
			const heads = T.locator('thead tr').first().locator('th');
			await expect(heads.nth(0)).not.toHaveAttribute('aria-describedby');
			const team = heads.nth(1);
			await expect(team).not.toHaveAccessibleName(/Text column/);
			await expect(team).toHaveAccessibleName(/^Team/);
			await expect(team).toHaveAccessibleDescription('Text column');
			await expect(team.locator('.hico')).toHaveAttribute('title', 'Text column');
			await expect(T.getByRole('button', { name: 'Team', exact: true })).toBeVisible();
		});

		test('header snippet replaces the label only; sort, resize and keyboard still work', async ({ h }) => {
			await h.mount('DataTableHeader', { mode: 'snippet' });
			const T = h.stage;
			await expect(T.getByTestId('hdr-custom')).toHaveText('Full Name');
			const btn = T.getByRole('button', { name: 'Full Name' });
			await btn.click();
			await expect(T.getByTestId('sort')).toHaveText('name:1');
			await expect(T.getByRole('columnheader', { name: /Full Name/ })).toHaveAttribute('aria-sort', 'ascending');
			await expect(btn.locator('svg')).toHaveCount(1); // sort indicator
			await btn.focus();
			await h.page.keyboard.press('Enter');
			await expect(T.getByTestId('sort')).toHaveText('name:-1');
			const grip = T.getByRole('separator', { name: 'Resize Name column' });
			const col = T.locator('colgroup col').first();
			const width = async () => parseFloat(await col.evaluate((e) => (e as HTMLElement).style.width));
			const before = await width();
			await grip.focus();
			await h.page.keyboard.press('ArrowRight');
			await expect.poll(width).toBeGreaterThan(before);
			const mid = await width();
			const b = (await grip.boundingBox())!;
			await h.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
			await h.page.mouse.down();
			await h.page.mouse.move(b.x + b.width / 2 + 40, b.y + b.height / 2, { steps: 4 });
			await h.page.mouse.up();
			expect(await width()).toBeGreaterThan(mid + 20);
		});

		test('icon column still sorts', async ({ h }) => {
			await h.mount('DataTableHeader', { mode: 'icons' });
			const T = h.stage;
			await T.getByRole('button', { name: 'Name', exact: true }).click();
			await expect(T.getByTestId('sort')).toHaveText('name:1');
			await T.getByRole('button', { name: 'Name', exact: true }).click();
			await expect(T.locator('tbody td').first()).toHaveText('Gamma');
		});
	});

if (wanted('DataTable'))
	test('column menu still opens (baseline)', async ({ h }) => {
		await h.mount('DataTable', { columnMenu: true, filterable: 'menu', rows: 7 });
		await h.stage.getByRole('button', { name: /column menu/ }).first().click();
		await expect(h.page.getByRole('dialog', { name: /column menu/ })).toBeVisible();
	});
