import { test, expect, type Harness } from './fixtures';

/** #420: the legend hides node categories (`hiddenCategories`), the primary node keeps its accent over its category's colour, and a narrow graph folds the legend. */

const node = (id: string, x: number, y: number, extra: Record<string, unknown> = {}) => ({ id, label: id.toUpperCase(), x, y, ...extra });
const nodes = [
	node('me', 0, 60, { category: 0, kind: 'primary' }), // the centre node: its primary accent wins over Person's colour
	node('mum', 260, 0, { category: 0 }),
	node('home', 260, 120, { category: 1 }),
	node('war', 520, 60, { category: 2 }),
	node('free', 520, 200) // no category: never hidden by a category
];
const edges = [
	{ id: 'e1', from: 'me', to: 'mum', kind: 'parent_of' },
	{ id: 'e2', from: 'me', to: 'home' },
	{ id: 'e3', from: 'mum', to: 'war' },
	{ id: 'e4', from: 'home', to: 'free' },
	{ id: 'e5', from: 'mum', to: 'free' }
];
const categories = [{ label: 'Person', color: 'rgb(10, 20, 30)' }, { label: 'Place', color: 'rgb(40, 50, 60)' }, 'Event'];

const mount = (h: Harness, props: Record<string, unknown> = {}, width?: number) =>
	h.mount('Graph', {}, { width, props: { nodes, edges, categories, fitOnMount: false, editable: false, legend: true, hiddenCategories: [], selected: [], ...props }, bind: ['hiddenCategories', 'selected'] });
const stripe = (h: Harness, id: string) => h.stage.locator(`.node[data-id="${id}"]`).evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
const resolve = (h: Harness, css: string) => h.stage.locator('.trg').evaluate((el, c) => { const s = document.createElement('span'); s.style.color = c; el.append(s); const v = getComputedStyle(s).color; s.remove(); return v; }, css);
const ids = (h: Harness) => h.stage.locator('.node').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.id).sort());

test.describe('#420 hiding node categories', () => {
	test('category rows are toggle buttons: a hidden category takes its nodes and their edges off the canvas and keeps its row', async ({ h }) => {
		await mount(h);
		const L = h.stage.locator('.legend');
		const place = L.getByRole('button', { name: 'Place' });
		await expect(place).toHaveAttribute('aria-pressed', 'true');
		await expect(place).toHaveAttribute('title', 'Show or hide Place nodes');
		await expect(h.stage.locator('.edge')).toHaveCount(5);

		await place.click();
		expect(await h.val('hiddenCategories')).toEqual([1]);
		await expect(place).toHaveAttribute('aria-pressed', 'false');
		expect(await ids(h)).toEqual(['free', 'me', 'mum', 'war']);
		// e2 (me -> home) and e4 (home -> free) touched the hidden node
		await expect(h.stage.locator('.edge')).toHaveCount(3);
		await expect(L.locator('[data-category]')).toHaveCount(3);

		await place.click();
		expect(await h.val('hiddenCategories')).toEqual([]);
		expect(await ids(h)).toHaveLength(5);
		await expect(h.stage.locator('.edge')).toHaveCount(5);

		// the app filters through the bound prop too; nodes without a category always stay
		await h.set('hiddenCategories', [0, 2]);
		expect(await ids(h)).toEqual(['free', 'home']);
		await expect(h.stage.locator('.edge')).toHaveCount(1);
		await expect(L.getByRole('button', { name: 'Person' })).toHaveAttribute('aria-pressed', 'false');
		await expect(L.getByRole('button', { name: 'Event' })).toHaveAttribute('aria-pressed', 'false');
		expect(await h.axe()).toEqual([]);
	});

	test('hiding a category drops its nodes from the selection, and the edge-kind filter still applies on top', async ({ h }) => {
		await mount(h, { selected: ['mum', 'home'], hiddenEdgeKinds: ['parent_of'] });
		await expect(h.stage.locator('.edge')).toHaveCount(4);
		await h.stage.locator('.legend').getByRole('button', { name: 'Person' }).click();
		expect(await h.val('selected')).toEqual(['home']);
		await expect(h.stage.locator('.edge')).toHaveCount(1); // home -> free
	});
});

test.describe('#420 the primary accent', () => {
	test("the primary node keeps the primary accent over its category's colour; an own colour still wins over both", async ({ h }) => {
		await h.theme('light');
		await mount(h);
		expect(await stripe(h, 'me')).toBe(await resolve(h, 'var(--tr-primary)'));
		expect(await stripe(h, 'mum')).toBe('rgb(10, 20, 30)');
		// the Person row keeps Person's colour, since mum is drawn in it
		expect(await h.stage.locator('.legend [data-category="0"] .lg-node').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(10, 20, 30)');
		await mount(h, { nodes: [node('me', 0, 0, { category: 0, kind: 'primary', color: 'rgb(1, 2, 3)' }), node('mum', 260, 0, { category: 0 })], edges: [] });
		expect(await stripe(h, 'me')).toBe('rgb(1, 2, 3)');
		// other kinds stay under their category's colour, as before
		await mount(h, { nodes: [node('ok', 0, 0, { category: 1, kind: 'success' })], edges: [] });
		expect(await stripe(h, 'ok')).toBe('rgb(40, 50, 60)');
	});
});

test.describe('#420 a narrow graph folds the legend', () => {
	test('at 400px the legend sits behind a button and opens below it; on a wide graph it shows as before', async ({ h }) => {
		await mount(h, {}, 400);
		const toggle = h.stage.locator('.lg-toggle');
		const legend = h.stage.locator('.legend');
		await expect(toggle).toBeVisible();
		await expect(toggle).toHaveAttribute('aria-expanded', 'false');
		await expect(legend).toBeHidden();
		// the button is small: it covers far less of the canvas than the legend did
		const tb = (await toggle.boundingBox())!, gb = (await h.stage.locator('.trg').boundingBox())!;
		expect(tb.width).toBeLessThan(gb.width / 3);

		await toggle.click();
		await expect(toggle).toHaveAttribute('aria-expanded', 'true');
		await expect(legend).toBeVisible();
		const lb = (await legend.boundingBox())!;
		expect(lb.y).toBeGreaterThanOrEqual(tb.y + tb.height);
		expect(lb.x + lb.width).toBeLessThanOrEqual(gb.x + gb.width);
		// the rows still work while open, and clicking the legend does not clear the selection or pan
		await legend.getByRole('button', { name: 'Event' }).click();
		expect(await h.val('hiddenCategories')).toEqual([2]);
		expect(await h.axe()).toEqual([]);
		await toggle.click();
		await expect(legend).toBeHidden();

		await mount(h, {}, 800);
		await expect(h.stage.locator('.lg-toggle')).toBeHidden();
		await expect(h.stage.locator('.legend')).toBeVisible();
	});
});
