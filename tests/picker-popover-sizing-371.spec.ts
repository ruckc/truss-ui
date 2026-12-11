import { test, expect, withFreshPage, originOf, type Harness } from './fixtures';
import { chromium, type Locator } from '@playwright/test';

// #371: Select, TreeSelect and MultiSelect size their popover with popoverWidth ('trigger' | 'content' | px), popoverMinWidth and
// popoverMaxWidth (Popover `width` / `maxWidth`), always inside the viewport, and wrap long labels with wrapLabels.

const LONG = 'North American Industry Classification System 541512 Computer Systems Design Services';
const options = [
	{ value: 'a', label: 'Alpha' },
	{ value: 'b', label: LONG, icon: 'info' },
	{ value: 'c', label: 'Charlie', description: 'A third option' },
	{ value: 'd', label: 'Delta' }
];
const shortOptions = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Bravo' }];
const nodes = [
	{ id: 'eu', label: 'Europe', children: [
		{ id: 'fr', label: 'France', children: [{ id: 'paris', label: 'Paris' }, { id: 'long', label: LONG }] },
		{ id: 'de', label: 'Germany' }
	] },
	{ id: 'aq', label: 'Antarctica' }
];

const pop = (h: Harness) => h.page.locator('.tr-popover[data-tr-popover]').last();
const box = async (l: Locator) => (await l.boundingBox())!;
/** The popover's box once it has settled (the rise animation, a resize re-placing it). */
async function settled(h: Harness) {
	const p = pop(h);
	await expect(p).toBeVisible();
	await h.animations();
	return box(p);
}
const insideViewport = (h: Harness, b: { x: number; y: number; width: number; height: number }) => {
	const vp = h.page.viewportSize()!;
	expect(b.x).toBeGreaterThanOrEqual(3.5);
	expect(b.x + b.width).toBeLessThanOrEqual(vp.width - 3.5);
};
const controlH = (h: Harness) => h.page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tr-control-h')));
/** The label of an option spans more than one line. */
const wraps = async (row: Locator) => row.locator('.text > span').first().evaluate((el) => el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).lineHeight) * 1.5);
const treeRowH = (h: Harness) => h.page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tr-tree-row-h')));

async function openSelect(h: Harness, props: Record<string, unknown>, width = 260) {
	await h.mount('Select', {}, { width, props: { options, ariaLabel: 'Code', ...props }, bind: ['value'] });
	const trigger = h.stage.getByRole('combobox', { name: 'Code' });
	await trigger.click();
	return { trigger, b: await settled(h), t: await box(trigger) };
}
async function openTree(h: Harness, props: Record<string, unknown>, width = 260) {
	await h.mount('TreeSelect', {}, { width, props: { nodes, ariaLabel: 'Place', expanded: ['eu', 'fr'], ...props }, bind: ['value'] });
	const trigger = h.stage.getByRole('combobox', { name: 'Place' });
	await trigger.click();
	return { trigger, b: await settled(h), t: await box(h.stage.locator('.tr-control').first()) };
}
async function openMulti(h: Harness, props: Record<string, unknown>, width = 260) {
	await h.mount('MultiSelect', {}, { width, props: { options, value: [], ariaLabel: 'Codes', ...props }, bind: ['value'] });
	const input = h.stage.getByRole('combobox', { name: 'Codes' });
	await input.click();
	return { input, b: await settled(h), t: await box(h.stage.locator('.tr-control').first()) };
}

test.describe('picker popover sizing (#371)', () => {
	test.describe('the default is unchanged', () => {
		test('Select: exactly the trigger, at least 180px, long labels wrap', async ({ h }) => {
			const { b, t } = await openSelect(h, {});
			expect(b.width).toBeCloseTo(t.width, 0);
			expect(await wraps(h.page.getByRole('option', { name: LONG }))).toBe(true); // wraps, as before
			await expect(pop(h).locator('.sizer')).toHaveCount(0);
			await h.page.keyboard.press('Escape');

			const narrow = await openSelect(h, {}, 120);
			expect(narrow.b.width).toBeCloseTo(180, 0);
		});
		test('TreeSelect: exactly the control, at least 240px, one line per row', async ({ h }) => {
			const { b, t } = await openTree(h, {});
			expect(b.width).toBeCloseTo(Math.max(t.width, 240), 0);
			const item = h.page.getByRole('treeitem', { name: LONG });
			expect((await box(item)).height).toBeCloseTo(await treeRowH(h), 0);
			const lbl = item.locator('.lbl');
			expect(await lbl.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true); // cut off with an ellipsis
			await h.page.keyboard.press('Escape');

			const narrow = await openTree(h, {}, 150);
			expect(narrow.b.width).toBeCloseTo(240, 0);
		});
		test('MultiSelect: at least the field, no width of its own', async ({ h }) => {
			const { b, t } = await openMulti(h, {}, 600);
			expect(b.width).toBeGreaterThanOrEqual(t.width - 0.5);
			expect(await pop(h).evaluate((el) => [el.style.width, el.style.maxWidth])).toEqual(['', '']);
		});
	});

	test.describe("popoverWidth 'content'", () => {
		test('Select grows to its longest option, on one line', async ({ h }) => {
			const { b, t } = await openSelect(h, { popoverWidth: 'content' });
			expect(b.width).toBeGreaterThan(t.width + 100);
			insideViewport(h, b);
			const row = h.page.getByRole('option', { name: LONG });
			expect((await box(row)).height).toBeCloseTo(await controlH(h), 0);
			expect(await pop(h).evaluate((el) => el.style.width)).toBe('max-content');
			// the left edges line up (align start, LTR)
			expect(b.x).toBeCloseTo(t.x, 0);
		});
		test('short options: still the trigger, or popoverMinWidth', async ({ h }) => {
			let r = await openSelect(h, { popoverWidth: 'content', options: shortOptions });
			expect(r.b.width).toBeCloseTo(r.t.width, 0);
			await h.page.keyboard.press('Escape');
			r = await openSelect(h, { popoverWidth: 'content', options: shortOptions, popoverMinWidth: 400 });
			expect(r.b.width).toBeCloseTo(400, 0);
		});
		test('Select: a virtualized list is as wide as its widest option, whatever the filter', async ({ h }) => {
			const many = Array.from({ length: 300 }, (_, i) => ({ value: `v${i}`, label: i === 250 ? LONG : `Option ${i}` }));
			const { b, t } = await openSelect(h, { popoverWidth: 'content', options: many });
			expect(b.width).toBeGreaterThan(t.width + 100);
			await expect(h.page.getByRole('listbox').locator('[aria-setsize]').first()).toBeAttached(); // virtualized
			await h.page.keyboard.type('Option 1');
			await h.animations();
			expect((await box(pop(h))).width).toBeCloseTo(b.width, 0);
		});
		test('TreeSelect grows to its longest row shown, wider as branches open', async ({ h }) => {
			const { b, t } = await openTree(h, { popoverWidth: 'content' });
			expect(b.width).toBeGreaterThan(t.width + 100);
			insideViewport(h, b);
			const lbl = h.page.getByRole('treeitem', { name: LONG }).locator('.lbl');
			expect(await lbl.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true); // not cut off
			await h.page.keyboard.press('Escape');

			const closed = await openTree(h, { popoverWidth: 'content', expanded: [] });
			expect(closed.b.width).toBeCloseTo(Math.max(closed.t.width, 240), 0);
		});
		test('MultiSelect grows to its longest option, virtualized or not', async ({ h }) => {
			const { b, t } = await openMulti(h, { popoverWidth: 'content' });
			expect(b.width).toBeGreaterThan(t.width + 100);
			const row = h.page.getByRole('option', { name: LONG });
			expect((await box(row)).height).toBeCloseTo(await controlH(h), 0);
			await h.page.keyboard.press('Escape');

			const r = await openMulti(h, { popoverWidth: 'content', virtualizeAbove: 0 });
			expect(r.b.width).toBeCloseTo(b.width, 0);
		});
		test('MultiSelect with loadOptions sizes to the loaded options', async ({ h }) => {
			await h.mount('MultiSelect', {}, {
				width: 260,
				props: { value: [], ariaLabel: 'Codes', popoverWidth: 'content', debounce: 10 },
				fns: { loadOptions: `() => async () => ${JSON.stringify(options)}` }
			});
			await h.stage.getByRole('combobox', { name: 'Codes' }).click();
			await expect(h.page.getByRole('option', { name: LONG })).toBeVisible();
			const b = await settled(h);
			expect(b.width).toBeGreaterThan(360);
		});
	});

	test.describe('a fixed popoverWidth', () => {
		test('Select: the px width, below the default floor; popoverMinWidth still a floor', async ({ h }) => {
			let r = await openSelect(h, { popoverWidth: 150 });
			expect(r.b.width).toBeCloseTo(150, 0);
			await h.page.keyboard.press('Escape');
			r = await openSelect(h, { popoverWidth: 420 });
			expect(r.b.width).toBeCloseTo(420, 0);
			await h.page.keyboard.press('Escape');
			r = await openSelect(h, { popoverWidth: 150, popoverMinWidth: 300 });
			expect(r.b.width).toBeCloseTo(300, 0);
		});
		test('TreeSelect and MultiSelect: the px width', async ({ h }) => {
			const tr = await openTree(h, { popoverWidth: 500 });
			expect(tr.b.width).toBeCloseTo(500, 0);
			await h.page.keyboard.press('Escape');
			const ms = await openMulti(h, { popoverWidth: 500 });
			expect(ms.b.width).toBeCloseTo(500, 0);
		});
		test("MultiSelect 'trigger': exactly the field", async ({ h }) => {
			const { b, t } = await openMulti(h, { popoverWidth: 'trigger', popoverMinWidth: 100 });
			expect(b.width).toBeCloseTo(t.width, 0);
		});
	});

	test.describe('clamping', () => {
		test('popoverMaxWidth caps content sizing (px and CSS lengths); labels wrap there', async ({ h }) => {
			let r = await openSelect(h, { popoverWidth: 'content', popoverMaxWidth: 360 });
			expect(r.b.width).toBeCloseTo(360, 0);
			expect(await wraps(h.page.getByRole('option', { name: LONG }))).toBe(true);
			await h.page.keyboard.press('Escape');
			r = await openSelect(h, { popoverWidth: 'content', popoverMaxWidth: '20rem' });
			expect(r.b.width).toBeCloseTo(320, 0);
			await h.page.keyboard.press('Escape');
			const tr = await openTree(h, { popoverWidth: 'content', popoverMaxWidth: 300 });
			expect(tr.b.width).toBeCloseTo(300, 0);
			await h.page.keyboard.press('Escape');
			const ms = await openMulti(h, { popoverWidth: 'content', popoverMaxWidth: 300 });
			expect(ms.b.width).toBeCloseTo(300, 0);
		});
		test('the trigger width wins over a smaller popoverMaxWidth', async ({ h }) => {
			const { b, t } = await openSelect(h, { popoverWidth: 'content', popoverMaxWidth: 100 }, 300);
			expect(b.width).toBeCloseTo(t.width, 0);
		});
		test('the viewport caps content, px and min widths, near either edge', async ({ h }) => {
			await h.page.setViewportSize({ width: 420, height: 800 });
			for (const props of [{ popoverWidth: 'content' }, { popoverWidth: 2000 }, { popoverWidth: 'content', popoverMaxWidth: '200vw' }, { popoverMinWidth: 1000 }]) {
				const r = await openSelect(h, props, 300);
				expect(r.b.width).toBeLessThanOrEqual(420 - 8 + 0.5);
				insideViewport(h, r.b);
				await h.page.keyboard.press('Escape');
			}
			// a trigger at the right edge: the popover moves left to stay inside
			await h.mount('Select', {}, { width: 120, props: { options, ariaLabel: 'Code', popoverWidth: 'content', fieldAttrs: { style: 'margin-inline-start: 280px' } } });
			await h.stage.getByRole('combobox', { name: 'Code' }).click();
			const b = await settled(h);
			insideViewport(h, b);
			expect(b.width).toBeGreaterThan(300);
			await h.page.keyboard.press('Escape');
			const tr = await openTree(h, { popoverWidth: 'content' }, 300);
			insideViewport(h, tr.b);
		});
	});

	test.describe('RTL', () => {
		test('content sizing lines up with the start (right) edge and stays inside the viewport', async ({ h }) => {
			await h.page.evaluate(() => document.getElementById('stage')!.setAttribute('dir', 'rtl'));
			try {
				const r = await openSelect(h, { popoverWidth: 'content' }, 300);
				expect(r.b.width).toBeGreaterThan(r.t.width);
				insideViewport(h, r.b);
				// the trigger sits at the stage's left; the popover's right edge follows the trigger's unless the viewport forbids it
				expect(Math.min(r.b.x + r.b.width, r.t.x + r.t.width)).toBeCloseTo(r.t.x + r.t.width, 0);
				await h.page.keyboard.press('Escape');

				const tr = await openTree(h, { popoverWidth: 400, wrapLabels: true });
				expect(tr.b.width).toBeCloseTo(400, 0);
				insideViewport(h, tr.b);
				// indent and the chevron follow the text direction: a child row's chevron is left of its parent's
				const parent = await box(h.page.getByRole('treeitem', { name: 'France' }).locator('.tw'));
				const child = await box(h.page.getByRole('treeitem', { name: LONG }).locator('.tw'));
				expect(child.x).toBeLessThan(parent.x);
				await h.page.keyboard.press('Escape');

				const ms = await openMulti(h, { popoverWidth: 'content', popoverMaxWidth: 360 });
				expect(ms.b.width).toBeCloseTo(360, 0);
				insideViewport(h, ms.b);
			} finally {
				await h.page.evaluate(() => document.getElementById('stage')!.removeAttribute('dir'));
			}
		});
	});

	test.describe('wrapLabels', () => {
		test('Select: rows wrap, the icon and tick stay on the first line, keyboard and aria still work', async ({ h }) => {
			const { trigger } = await openSelect(h, { wrapLabels: true, value: 'b', popoverWidth: 260 });
			const ch = await controlH(h);
			const row = h.page.getByRole('option', { name: LONG });
			const rb = await box(row);
			expect(rb.height).toBeGreaterThan(ch + 10);
			for (const icon of await row.locator('.tr-icon').all()) {
				const ib = await box(icon);
				expect(ib.y + ib.height / 2).toBeCloseTo(rb.y + ch / 2, 0);
			}
			const first = await box(row.locator('.text > span').first());
			const lh = await row.locator('.text').evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
			expect(first.y - rb.y).toBeCloseTo((ch - lh) / 2, 0);
			await expect(row).toHaveAttribute('aria-selected', 'true');
			const input = h.page.getByRole('textbox', { name: 'Filter options' });
			await expect(input).toHaveAttribute('aria-activedescendant', /-opt-1$/);
			await h.page.keyboard.press('ArrowDown');
			await expect(input).toHaveAttribute('aria-activedescendant', /-opt-2$/);
			await h.page.keyboard.press('ArrowUp');
			await h.page.keyboard.press('ArrowUp');
			await expect(input).toHaveAttribute('aria-activedescendant', /-opt-0$/);
			await h.page.keyboard.press('Enter');
			expect(await h.val('value')).toBe('a');
			await expect(trigger).toBeFocused();
			await expect(h.page.getByRole('listbox')).toHaveCount(0);
		});
		test('Select: a virtualized list of wrapped rows keeps the active option mounted and in view', async ({ h }) => {
			const many = Array.from({ length: 300 }, (_, i) => ({ value: `v${i}`, label: `${i} ${i % 3 ? 'Short' : LONG}` }));
			await openSelect(h, { wrapLabels: true, options: many, popoverWidth: 220 });
			const input = h.page.getByRole('textbox', { name: 'Filter options' });
			for (let i = 0; i < 12; i++) await h.page.keyboard.press('ArrowDown');
			await expect(input).toHaveAttribute('aria-activedescendant', /-opt-12$/);
			const list = h.page.getByRole('listbox');
			const active = list.locator('[data-active="true"]');
			await expect(active).toHaveAttribute('aria-posinset', '13');
			await expect(active).toHaveAttribute('aria-setsize', '300');
			const inView = async () => {
				const [a, l] = [await box(active), await box(list)];
				// (VirtualList's scroll math leaves out the list's 4px padding, with rows of any height)
				return a.y >= l.y - 5 && a.y + a.height <= l.y + l.height + 5;
			};
			await expect.poll(inView).toBe(true);
			await h.page.keyboard.press('End');
			await expect(input).toHaveAttribute('aria-activedescendant', /-opt-299$/);
			await expect(active).toHaveAttribute('aria-posinset', '300');
			await expect.poll(inView).toBe(true);
			await h.page.keyboard.press('Enter');
			expect(await h.val('value')).toBe('v299');
		});
		test('Select wrapLabels={false}: one line each, cut off', async ({ h }) => {
			await openSelect(h, { wrapLabels: false });
			const row = h.page.getByRole('option', { name: LONG });
			expect((await box(row)).height).toBeCloseTo(await controlH(h), 0);
			expect(await row.locator('.text > span').first().evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
		});
		test('TreeSelect: rows wrap, chevron, checkbox and icon stay on the first line, indent and keyboard kept', async ({ h }) => {
			await openTree(h, { wrapLabels: true, multiple: true });
			const rh = await treeRowH(h);
			const item = h.page.getByRole('treeitem', { name: LONG });
			const ib = await box(item);
			expect(ib.height).toBeGreaterThan(rh + 10);
			const lbl = item.locator('.lbl');
			expect(await lbl.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
			for (const part of [item.locator('.tw'), item.locator('.ck'), item.locator(':scope > .tr-icon')]) {
				const pb = await box(part);
				expect(pb.y + pb.height / 2).toBeCloseTo(ib.y + rh / 2, 0);
			}
			// the indent: the child's label starts right of its parent's
			const parentLbl = await box(h.page.getByRole('treeitem', { name: 'France' }).locator('.lbl'));
			expect((await box(lbl)).x).toBeGreaterThan(parentLbl.x + 10);
			await expect(item).toHaveAttribute('aria-level', '3');
			await expect(item).toHaveAttribute('aria-posinset', '2');

			// keyboard: Europe (focused first) → France → Paris → the long one → Germany
			await expect(h.page.getByRole('treeitem', { name: 'Europe' })).toBeFocused();
			for (let i = 0; i < 3; i++) await h.page.keyboard.press('ArrowDown');
			await expect(item).toBeFocused();
			await h.page.keyboard.press('Space');
			expect(await h.val('value')).toEqual(['long']);
			await expect(item.getByRole('checkbox')).toBeChecked();
			await h.page.keyboard.press('ArrowDown');
			await expect(h.page.getByRole('treeitem', { name: 'Germany' })).toBeFocused();
			await h.page.keyboard.press('End');
			await expect(h.page.getByRole('treeitem', { name: 'Antarctica' })).toBeFocused();
		});
		test('TreeSelect single: Enter on a wrapped row chooses it and closes', async ({ h }) => {
			const { trigger } = await openTree(h, { wrapLabels: true, popoverWidth: 'content', popoverMaxWidth: 300 });
			for (let i = 0; i < 3; i++) await h.page.keyboard.press('ArrowDown');
			await h.page.keyboard.press('Enter');
			expect(await h.val('value')).toBe('long');
			await expect(trigger).toBeFocused();
			await expect(h.page.getByRole('tree')).toHaveCount(0);
		});
		test('MultiSelect: rows wrap, the icon stays on the first line, keyboard and aria still work', async ({ h }) => {
			const { input } = await openMulti(h, { wrapLabels: true, popoverWidth: 'trigger' });
			const ch = await controlH(h);
			const row = h.page.getByRole('option', { name: LONG });
			const rb = await box(row);
			expect(rb.height).toBeGreaterThan(ch + 10);
			const ib = await box(row.locator('.tr-icon').first());
			expect(ib.y + ib.height / 2).toBeCloseTo(rb.y + ch / 2, 0);
			await expect(input).toHaveAttribute('aria-activedescendant', /-opt-0$/);
			await input.press('ArrowDown');
			await expect(input).toHaveAttribute('aria-activedescendant', /-opt-1$/);
			await input.press('Enter');
			expect(await h.val('value')).toEqual(['b']);
			await expect(row).toHaveAttribute('aria-selected', 'true');
			// a pick clears the query and the active option goes back to the first
			await input.press('ArrowDown');
			await expect(input).toHaveAttribute('aria-activedescendant', /-opt-1$/);
		});
		test('MultiSelect wrapLabels={false}: one line each, cut off', async ({ h }) => {
			await openMulti(h, { wrapLabels: false, popoverWidth: 'trigger' });
			const row = h.page.getByRole('option', { name: LONG });
			expect((await box(row)).height).toBeCloseTo(await controlH(h), 0);
			expect(await row.locator('.text > span').first().evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
		});
	});

	test.describe('review follow-ups', () => {
		test("'min-trigger': the trigger and the floor are a minimum, a long option widens it", async ({ h }) => {
			let r = await openSelect(h, { popoverWidth: 'min-trigger' });
			expect(r.b.width).toBeGreaterThan(r.t.width + 50);
			expect(await pop(h).evaluate((el) => el.style.width)).toBe('');
			insideViewport(h, r.b);
			await h.page.keyboard.press('Escape');
			r = await openSelect(h, { popoverWidth: 'min-trigger', options: shortOptions }, 120);
			expect(r.b.width).toBeCloseTo(180, 0);
			await h.page.keyboard.press('Escape');
			const tr = await openTree(h, { popoverWidth: 'min-trigger', expanded: [] }, 150);
			expect(tr.b.width).toBeCloseTo(240, 0);
			await h.page.keyboard.press('Escape');
			// MultiSelect's default, named
			const ms = await openMulti(h, { popoverWidth: 'min-trigger' }, 600);
			expect(ms.b.width).toBeGreaterThanOrEqual(ms.t.width - 0.5);
			expect(await pop(h).evaluate((el) => el.style.width)).toBe('');
		});

		test("'content' with classic scrollbars: the longest option stays on one line once scrolled into view", async ({ h, browserName }) => {
			test.skip(browserName !== 'chromium', 'launches a second Chromium without --hide-scrollbars');
			test.setTimeout(300_000); // a second browser loads the whole harness
			// Playwright's headless Chromium hides scrollbars (--hide-scrollbars): launch one that draws classic, space-taking ones
			const browser = await chromium.launch({ ...test.info().project.use.launchOptions, ignoreDefaultArgs: ['--hide-scrollbars'] });
			try {
				await withFreshPage(browser, originOf(h), async (h) => {
					for (const n of [30, 300]) {
						const list = Array.from({ length: n }, (_, i) => ({ value: `v${i}`, label: i === n - 1 ? LONG : `Option ${i}` }));
						await openSelect(h, { popoverWidth: 'content', options: list, value: `v${n - 1}` }); // chosen: bold, with its tick, so no slack is left
						const lb = h.page.getByRole('listbox');
						const sb = await lb.evaluate((el) => (el as HTMLElement).offsetWidth - el.clientWidth);
						test.skip(sb <= 5, 'overlay scrollbars take no width: nothing to check');
						await h.page.keyboard.press('End');
						const row = h.page.getByRole('option', { name: LONG });
						await expect(row).toBeVisible();
						expect(await wraps(row)).toBe(false);
						expect(await row.locator('.text > span').first().evaluate((el, sb) => el.getBoundingClientRect().right <= el.closest('[role=listbox]')!.getBoundingClientRect().right - sb + 0.5, sb)).toBe(true);
						await h.page.keyboard.press('Escape');

						await openMulti(h, { popoverWidth: 'content', options: list, value: [`v${n - 1}`] });
						await h.page.keyboard.press('ArrowUp'); // wraps to the last option
						const mrow = h.page.getByRole('option', { name: LONG });
						await expect(mrow).toBeVisible();
						expect(await wraps(mrow)).toBe(false);
						await h.page.keyboard.press('Escape');
					}
				});
			} finally {
				await browser.close();
			}
		});

		test('the sizer adds no option and nothing to the accessibility tree', async ({ h }) => {
			await openSelect(h, { popoverWidth: 'content' });
			await expect(h.page.getByRole('option')).toHaveCount(options.length);
			await expect(pop(h).locator('.sizer [role], .sizer .opt')).toHaveCount(0);
			expect((await pop(h).ariaSnapshot()).split(LONG).length - 1).toBe(1);
			await h.page.keyboard.press('Escape');
			await openMulti(h, { popoverWidth: 'content' });
			await expect(h.page.getByRole('option')).toHaveCount(options.length);
			expect((await pop(h).ariaSnapshot()).split(LONG).length - 1).toBe(1);
		});

		test('MultiSelect with loadOptions: the content width never shrinks while typing, and starts over when reopened', async ({ h }) => {
			await h.mount('MultiSelect', {}, {
				width: 260,
				props: { value: [], ariaLabel: 'Codes', popoverWidth: 'content', debounce: 10 },
				fns: { loadOptions: `() => async (q) => ${JSON.stringify(options)}.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()))` }
			});
			const input = h.stage.getByRole('combobox', { name: 'Codes' });
			await input.click();
			await expect(h.page.getByRole('option', { name: LONG })).toBeVisible();
			const widths = [(await settled(h)).width];
			for (const q of ['d', 'de', 'del', 'delt', 'delta', 'x', '']) {
				await input.fill(q);
				await h.settle(80);
				await h.animations();
				widths.push((await box(pop(h))).width);
			}
			for (let i = 1; i < widths.length; i++) expect(widths[i]).toBeGreaterThanOrEqual(widths[i - 1] - 0.5);
			expect(widths[0]).toBeGreaterThan(360);
			// reopened on a query whose results are all short: the running maximum was reset on close
			await input.fill('delta');
			await h.settle(80);
			await input.press('Escape');
			await expect(h.page.getByRole('listbox')).toHaveCount(0);
			await expect(input).toHaveValue('delta');
			await input.press('ArrowDown');
			await expect(h.page.getByRole('option')).toHaveCount(1);
			const again = await settled(h);
			expect(again.width).toBeLessThan(widths[0] - 50);
		});

		test('Popover in-flow (fixed={false}): own widths are capped by the viewport too', async ({ h }) => {
			for (const [popWidth, popMaxWidth, css] of [['content', undefined, 'calc(100vw - 8px)'], [2000, undefined, 'calc(100vw - 8px)'], [300, 150, 'min(150px, 100vw - 8px)'], [undefined, undefined, '']] as const) {
				await h.mount('PopoverLab', { fixed: false, popWidth, popMaxWidth } as never);
				await h.stage.getByTestId('pop-trigger').click();
				const p = pop(h);
				await expect(p).toBeVisible();
				// the browser normalises calc() / min() (`calc(-8px + 100vw)`): compare the parts
				const got = await p.evaluate((el) => el.style.maxWidth);
				if (!css) expect(got).toBe('');
				else for (const part of css.match(/\d+(px|vw)/g)!) expect(got).toContain(part);
				expect((await box(p)).width).toBeLessThanOrEqual(h.page.viewportSize()!.width - 8 + 0.5);
				await h.stage.getByTestId('pop-trigger').click();
			}
		});

		test('MultiSelect content / px widths away from the viewport edge stay inside it (fixed, clamped), LTR and RTL', async ({ h }) => {
			await h.page.setViewportSize({ width: 420, height: 800 });
			try {
				for (const dir of ['ltr', 'rtl']) {
					await h.page.evaluate((d) => document.getElementById('stage')!.setAttribute('dir', d), dir);
					for (const popoverWidth of ['content', 380]) {
						await h.mount('MultiSelect', {}, { width: 390, props: { options, value: [], ariaLabel: 'Codes', popoverWidth, style: 'margin-inline-start: 260px; width: 110px' } });
						await h.stage.getByRole('combobox', { name: 'Codes' }).click();
						const b = await settled(h);
						expect(await pop(h).getAttribute('data-fixed')).toBe('true');
						insideViewport(h, b);
						expect(b.width).toBeGreaterThan(300);
						await h.page.keyboard.press('Escape');
					}
				}
			} finally {
				await h.page.evaluate(() => document.getElementById('stage')!.removeAttribute('dir'));
			}
		});

		test("Popover maxWidth 'none' adds no cap of its own; the default MultiSelect DOM has no wrapper", async ({ h }) => {
			await h.mount('PopoverLab', { fixed: false, popWidth: 'content', popMaxWidth: 'none' } as never);
			await h.stage.getByTestId('pop-trigger').click();
			expect(await pop(h).evaluate((el) => el.style.maxWidth)).toContain('100vw');
			await h.stage.getByTestId('pop-trigger').click();
			await openMulti(h, {});
			await expect(pop(h).locator('.pop')).toHaveCount(0);
		});

		test('MultiSelect with loadOptions and allowCreate: the "Create …" row does not widen the list', async ({ h }) => {
			await h.mount('MultiSelect', {}, {
				width: 260,
				props: { value: [], ariaLabel: 'Codes', popoverWidth: 'content', allowCreate: true, debounce: 10 },
				fns: { loadOptions: `() => async () => []` }
			});
			const input = h.stage.getByRole('combobox', { name: 'Codes' });
			await input.click();
			await input.fill('a-very-long-free-text-tag-that-would-otherwise-widen-the-list-a-lot');
			await expect(h.page.getByRole('option', { name: /Create/ })).toBeVisible();
			await h.settle(80);
			expect(await pop(h).locator('.sizer-row').count()).toBe(0);
		});
	});
});
