import { test, expect } from './fixtures';
import type { Harness } from './fixtures';

// ───────────────────────────── Button / MenuButton label truncation (#244)
const long = 'A very long conversation title that cannot possibly fit next to the other buttons in a phone sized dock header';
const tip = (h: Harness) => h.page.locator('[role="tooltip"]');
const geo = (h: Harness, id: string) => h.stage.getByTestId(id).evaluate((e) => {
	const r = e.getBoundingClientRect();
	const l = e.querySelector('.label') as HTMLElement;
	const svgs = [...e.querySelectorAll('svg')].map((s) => { const b = s.getBoundingClientRect(); return { l: b.left, r: b.right, w: b.width }; });
	return { l: r.left, r: r.right, w: r.width, cut: l.scrollWidth > l.clientWidth, ell: getComputedStyle(l).textOverflow, svgs };
});

test.describe('Button and MenuButton label truncation', () => {
	test('a MenuButton in a 390px row shrinks, ends in an ellipsis and keeps the chevron and its neighbours inside the row', async ({ h }) => {
		await h.mount('Truncate', { width: 390 });
		const row = (await h.stage.getByTestId('row').boundingBox())!;
		const mb = await geo(h, 'mb');
		expect(mb.ell).toBe('ellipsis');
		expect(mb.cut).toBe(true);
		expect(mb.r).toBeLessThanOrEqual(row.x + row.width);
		const chevron = mb.svgs[mb.svgs.length - 1];
		expect(chevron.w).toBe(16);
		expect(chevron.r).toBeLessThanOrEqual(mb.r);
		// the icon buttons beside it are not overlapped
		const rest = await h.stage.getByTestId('row').getByRole('button', { name: 'New' }).boundingBox();
		expect(rest!.x).toBeGreaterThanOrEqual(mb.r);
		const more = await h.stage.getByTestId('row').getByRole('button', { name: 'More' }).boundingBox();
		expect(more!.x + more!.width).toBeLessThanOrEqual(row.x + row.width);
	});

	test('a Button with an icon, a chevron and a count keeps all three whole when its label is cut', async ({ h }) => {
		await h.mount('Truncate', { width: 300 });
		const b = await geo(h, 'btn');
		expect(b.w).toBeLessThanOrEqual(300);
		expect(b.cut).toBe(true);
		expect(b.svgs.map((s) => s.w)).toEqual([16, 16]);
		expect(await h.stage.getByTestId('btn').locator('.count').isVisible()).toBe(true);
	});

	test('the accessible name stays the full label', async ({ h }) => {
		await h.mount('Truncate', { width: 390 });
		await expect(h.stage.getByTestId('mb')).toHaveAccessibleName(long);
		await expect(h.stage.getByTestId('btn')).toHaveAccessibleName(new RegExp(`^${long}\\s*, 3$`));
		expect(await h.audit()).toEqual([]);
	});

	test('the full text shows as a tooltip on hover and focus only while the label is cut, and the name is not repeated for assistive tech', async ({ h }) => {
		await h.mount('Truncate', { width: 390 });
		await h.stage.getByTestId('mb').hover();
		await expect(tip(h)).toHaveText(long);
		await expect(h.stage.getByTestId('mb')).not.toHaveAttribute('aria-describedby', /./);
		await h.page.mouse.move(0, 0);
		await expect(tip(h)).toHaveCount(0);
		await h.stage.getByTestId('mb').focus();
		await h.page.keyboard.press('Shift');
		await h.page.keyboard.press('Tab');
		await h.page.keyboard.press('Shift+Tab');
		await expect(tip(h)).toHaveText(long);
		await h.page.keyboard.press('Escape');
		await expect(tip(h)).toHaveCount(0);
	});

	test('no tooltip when the label fits, or when tooltip is false', async ({ h }) => {
		await h.mount('Truncate', { width: 390, label: 'Short' });
		expect((await geo(h, 'mb')).cut).toBe(false);
		await h.stage.getByTestId('mb').hover();
		await h.page.waitForTimeout(600);
		await expect(tip(h)).toHaveCount(0);
		await h.page.mouse.move(0, 0);
		await h.mount('Truncate', { width: 390, tooltip: false });
		await h.stage.getByTestId('mb').hover();
		await h.page.waitForTimeout(600);
		await expect(tip(h)).toHaveCount(0);
	});

	test('an explicit tooltip string still wins over the label', async ({ h }) => {
		await h.mount('Truncate', { width: 390, tooltip: 'Switch conversation' });
		await h.stage.getByTestId('btn').hover();
		await expect(tip(h)).toHaveText('Switch conversation');
	});

	test('a label that is cut by resizing the container gets the tip', async ({ h }) => {
		await h.mount('Truncate', { width: 900, label: 'Medium length label here' });
		expect((await geo(h, 'mb')).cut).toBe(false);
		await h.stage.getByTestId('row').evaluate((e) => ((e as HTMLElement).style.width = '220px'));
		expect((await geo(h, 'mb')).cut).toBe(true);
		await h.stage.getByTestId('mb').hover();
		await expect(tip(h)).toHaveText('Medium length label here');
	});
});
