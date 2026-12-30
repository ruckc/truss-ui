import { test, expect, expectNoAxeViolations, type Harness } from './fixtures';

// Tree node actions in compact density (WCAG 2.5.8): a small Button is 20px there, and the focused row (a target itself) wraps the actions, so
// spacing cannot excuse it; the actions keep their small buttons at least 24px and a row with actions is at least 24px tall to hold them.

const density = (h: Harness, d: string | null) =>
	h.page.evaluate((v) => (v ? document.documentElement.setAttribute('data-density', v) : document.documentElement.removeAttribute('data-density')), d);
const sizes = (h: Harness, sel: string) =>
	h.stage.locator(sel).evaluateAll((els) => els.filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, top: r.top }; }));

test.afterEach(async ({ h }) => { await density(h, null); });

test('compact: action buttons are 24px, rows with actions 24px tall, and axe finds no target-size violation', async ({ h }) => {
	await density(h, 'compact');
	await h.mount('TreeOptions', { actions: true, actionsVisibility: 'always', status: true, statusTip: true, selected0: 'units' });
	const btns = await sizes(h, '.acts button');
	expect(btns.length).toBeGreaterThan(4);
	for (const b of btns) { expect(b.w).toBeGreaterThanOrEqual(24); expect(b.h).toBeGreaterThanOrEqual(24); }
	for (const r of await sizes(h, 'li[role="treeitem"]')) expect(r.h).toBe(24);
	for (const t of ['light', 'dark'] as const) {
		await h.theme(t);
		await expectNoAxeViolations(h);
	}
});

test('compact without actions keeps the 22px density row, and default density keeps its own row and button sizes', async ({ h }) => {
	await density(h, 'compact');
	await h.mount('TreeOptions', {});
	for (const r of await sizes(h, 'li[role="treeitem"]')) expect(r.h).toBe(22);
	await density(h, null);
	await h.mount('TreeOptions', { actions: true, actionsVisibility: 'always' });
	for (const r of await sizes(h, 'li[role="treeitem"]')) expect(r.h).toBe(28);
	for (const b of await sizes(h, '.acts button')) expect(b.h).toBe(24);
});

test('compact virtual list with actions and rowHeight 20: the list is measured on the 24px pitch its rows are drawn at', async ({ h }) => {
	await density(h, 'compact');
	// 12 folders of 4 files, all expanded: 60 rows; a rowHeight under 24 must not leave the window, padding and paging on the smaller pitch
	await h.mount('TreeAdvanced', { virtual: true, actions: true, rowHeight: 20, folders: 12, per: 4, height: 200 });
	const scroller = h.stage.locator('.scroll[data-scroll]');
	await expect.poll(() => scroller.evaluate((e) => e.scrollHeight)).toBe(60 * 24);
	for (const r of await sizes(h, 'li[role="treeitem"]')) expect(r.h).toBe(24);
	// End: the last row gets focus and is fully inside the scroller
	await h.stage.locator('li[role="treeitem"][tabindex="0"]').focus();
	await h.page.keyboard.press('End');
	const last = h.stage.locator('li[role="treeitem"]:focus');
	await expect(last).toHaveAttribute('data-id', 'f11-3');
	const [sb, lb] = await Promise.all([scroller.boundingBox(), last.boundingBox()]);
	expect(lb!.y).toBeGreaterThanOrEqual(sb!.y - 0.5);
	expect(lb!.y + lb!.height).toBeLessThanOrEqual(sb!.y + sb!.height + 0.5);
});
