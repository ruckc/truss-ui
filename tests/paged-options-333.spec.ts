import { test, expect, type Harness } from './fixtures';

const KINDS = ['Combobox', 'MultiSelect'] as const;
type Kind = (typeof KINDS)[number];

const list = (h: Harness) => h.stage.getByRole('listbox');
const input = (h: Harness) => h.stage.getByRole('combobox');
const scroller = (h: Harness) => h.stage.locator('[role="listbox"]');

// ───── the wheel-scroll regression: hovering a row of a virtualized list must not pull the list back to it
// rows with a description are taller than the estimate, so they are measured as they render (what re-aimed the list at the hovered row)
const many = Array.from({ length: 400 }, (_, i) => ({ value: `s${i}`, label: `Static ${i + 1}`, description: `Row ${i + 1}` }));
for (const kind of KINDS) {
	test(`${kind}: on a virtualized static list, scrollTop sticks after hovering a row`, async ({ h }) => {
		await h.mount(kind, {}, { props: { options: many, ...(kind === 'MultiSelect' ? { value: [] } : {}) } });
		await input(h).click();
		await expect(list(h)).toBeVisible();
		await h.settle(500); // past the opening scroll's settle window
		const row = h.stage.getByRole('option', { name: 'Static 3', exact: true });
		await row.hover();
		await row.hover({ position: { x: 20, y: 10 } });
		await expect(row).toHaveAttribute('data-active', 'true');
		// right after the hover, setting scrollTop sticks (the hover used to aim the list at the row and pull it back)
		await scroller(h).evaluate((el) => { el.scrollTop = 3000; });
		await h.settle(250);
		expect(await scroller(h).evaluate((el) => el.scrollTop)).toBeGreaterThan(2900); // rows measured above the viewport may nudge it a little, never back
		// the wheel, with the pointer drifting onto the rows that pass under it, scrolls on and stays
		await h.page.mouse.wheel(0, 1500);
		await expect.poll(() => scroller(h).evaluate((el) => el.scrollTop)).toBeGreaterThan(4000);
		const box = (await scroller(h).boundingBox())!;
		await h.page.mouse.move(box.x + 30, box.y + 60);
		await scroller(h).evaluate((el) => { el.scrollTop += 2000; });
		await h.settle(250);
		expect(await scroller(h).evaluate((el) => el.scrollTop)).toBeGreaterThan(6000);
		// the keyboard still brings the active option into view
		await scroller(h).evaluate((el) => { el.scrollTop = 0; });
		await h.settle(100);
		await input(h).press('ArrowDown');
		const active = h.stage.locator('[role="option"][data-active="true"]');
		await expect(active).toBeInViewport();
	});
}
