import { test, expect, type Harness } from './fixtures';

/** #409: edge kinds of your own (any string) with labels and colours, filtered by `hiddenEdgeKinds` and listed by the legend; categories with colours. */

const node = (id: string, x: number, y: number, extra: Record<string, unknown> = {}) => ({ id, label: id.toUpperCase(), x, y, ...extra });
const nodes = [node('a', 0, 0), node('b', 260, 0), node('c', 260, 120), node('d', 520, 60), node('e', 520, 200)];
const edges = [
	{ id: 'e1', from: 'a', to: 'b', kind: 'owns' },
	{ id: 'e2', from: 'a', to: 'c', kind: 'parent_of' },
	{ id: 'e3', from: 'b', to: 'd', kind: 'x_custom' },
	{ id: 'e4', from: 'c', to: 'd', kind: 'danger' },
	{ id: 'e5', from: 'c', to: 'e', kind: 'owns' },
	{ id: 'e6', from: 'd', to: 'e' }
];
const edgeKinds = { parent_of: { label: 'Parent of', color: 'rgb(1, 2, 3)' }, owns: { label: 'Owns' } };
// light theme values of the graph's palette copy (--trg-s2, --trg-s3)
const S2 = 'rgb(235, 104, 52)', S3 = 'rgb(27, 175, 122)';

const mount = (h: Harness, props: Record<string, unknown>, bind: string[] = []) =>
	h.mount('Graph', {}, { props: { nodes, edges, fitOnMount: false, editable: false, hiddenEdgeKinds: [], ...props }, bind: ['hiddenEdgeKinds', ...bind] });
const strokeOf = (h: Harness, kind: string) => h.stage.locator(`.edge[data-kind="${kind}"] .line`).first().evaluate((el) => getComputedStyle(el).stroke);
const lineOf = (h: Harness, name: string) => h.stage.locator('.legend').getByRole('button', { name }).locator('.lg-line').evaluate((el) => getComputedStyle(el).borderTopColor);
/** What a CSS colour resolves to inside the graph. */
const resolve = (h: Harness, css: string) => h.stage.locator('.trg').evaluate((el, c) => { const s = document.createElement('span'); s.style.color = c; el.append(s); const v = getComputedStyle(s).color; s.remove(); return v; }, css);

test.describe('#409 edge kinds of your own', () => {
	test('a kind takes its colour from edgeKinds, else the next palette slot (listed kinds first, then by name); the intents keep their tokens', async ({ h }) => {
		await h.theme('light');
		await mount(h, { edgeKinds });
		expect(await strokeOf(h, 'parent_of')).toBe('rgb(1, 2, 3)');
		expect(await strokeOf(h, 'owns')).toBe(S2); // second listed kind of your own
		expect(await strokeOf(h, 'x_custom')).toBe(S3); // unlisted: after the listed ones
		expect(await strokeOf(h, 'danger')).toBe(await resolve(h, 'var(--tr-danger)'));
		expect(await strokeOf(h, 'neutral')).toBe(await resolve(h, 'var(--tr-outline)'));
		// the order of the edges does not change a colour
		await mount(h, { edgeKinds, edges: [...edges].reverse() });
		expect(await strokeOf(h, 'owns')).toBe(S2);
		expect(await strokeOf(h, 'x_custom')).toBe(S3);
		// without edgeKinds, kinds of your own are ordered by name: owns, parent_of, x_custom
		await mount(h, {});
		expect(await strokeOf(h, 'owns')).toBe(await resolve(h, 'var(--trg-s1)'));
		expect(await strokeOf(h, 'parent_of')).toBe(S2);
		expect(await strokeOf(h, 'x_custom')).toBe(S3);
		// an intent can be recoloured too, and the colour follows edgeKinds when it changes
		await mount(h, { edgeKinds: { danger: { color: 'rgb(9, 9, 9)' } } }, ['edgeKinds']);
		expect(await strokeOf(h, 'danger')).toBe('rgb(9, 9, 9)');
		await h.set('edgeKinds', { danger: { color: 'rgb(8, 8, 8)' } });
		await expect.poll(() => strokeOf(h, 'danger')).toBe('rgb(8, 8, 8)');
	});

	test('the legend lists the kinds in use, in edgeKinds order then by appearance, with their labels and colours, and toggles hiddenEdgeKinds', async ({ h }) => {
		await h.theme('light');
		await mount(h, { edgeKinds, legend: true });
		const L = h.stage.locator('.legend');
		const buttons = L.getByRole('button');
		await expect(buttons).toHaveText(['Parent of', 'Owns', 'X_custom', 'Danger', 'Neutral']);
		expect(await lineOf(h, 'Parent of')).toBe('rgb(1, 2, 3)');
		expect(await lineOf(h, 'Owns')).toBe(S2);
		expect(await lineOf(h, 'X_custom')).toBe(S3);
		expect(await lineOf(h, 'Danger')).toBe(await resolve(h, 'var(--tr-danger)'));
		await expect(L.getByRole('button', { name: 'Owns' })).toHaveAttribute('title', 'Show or hide Owns edges');

		await expect(h.stage.locator('.edge[data-kind="owns"]')).toHaveCount(2);
		await L.getByRole('button', { name: 'Owns' }).click();
		await expect(h.stage.locator('.edge[data-kind="owns"]')).toHaveCount(0);
		await expect(h.stage.locator('.edge')).toHaveCount(4);
		expect(await h.val('hiddenEdgeKinds')).toEqual(['owns']);
		await expect(L.getByRole('button', { name: 'Owns' })).toHaveAttribute('aria-pressed', 'false');
		// a hidden kind keeps its row, so it can be shown again
		await expect(buttons).toHaveCount(5);
		await L.getByRole('button', { name: 'Owns' }).click();
		await expect(h.stage.locator('.edge[data-kind="owns"]')).toHaveCount(2);

		// the app filters through the bound prop too
		await h.set('hiddenEdgeKinds', ['parent_of', 'x_custom']);
		await expect(h.stage.locator('.edge[data-kind="parent_of"], .edge[data-kind="x_custom"]')).toHaveCount(0);
		await expect(L.getByRole('button', { name: 'Parent of' })).toHaveAttribute('aria-pressed', 'false');
		await expect(L.getByRole('button', { name: 'Owns' })).toHaveAttribute('aria-pressed', 'true');
		expect(await h.axe()).toEqual([]);
	});

	test('legend={{ edges }} lists exactly those kinds, its labels win over edgeKinds, and kind names are looked up as own keys only', async ({ h }) => {
		await mount(h, { edgeKinds, legend: { edges: { owns: 'Owner of', parent_of: '' } } });
		// an empty label in the legend still wins (own key), the edgeKinds label is the fallback only when the key is missing
		await expect(h.stage.locator('.legend').getByRole('button')).toHaveCount(2);
		await expect(h.stage.locator('.legend .lg-edge').first()).toHaveText('Owner of');
		await mount(h, { legend: { edges: { owns: 'Owner of', parent_of: undefined } }, edgeKinds });
		await expect(h.stage.locator('.legend .lg-edge').nth(1)).toHaveText('Parent of');
		// a kind the legend lists but no edge uses still gets its colour: its own from edgeKinds, else a palette slot
		await h.theme('light');
		await mount(h, { legend: { edges: { owns: 'Owns', sibling_of: 'Sibling of', cousin_of: 'Cousin of' } }, edgeKinds: { ...edgeKinds, sibling_of: { color: 'rgb(4, 5, 6)' } } });
		await expect(h.stage.locator('.edge[data-kind="sibling_of"]')).toHaveCount(0);
		expect(await lineOf(h, 'Sibling of')).toBe('rgb(4, 5, 6)');
		expect(await lineOf(h, 'Cousin of')).toBe(await resolve(h, 'var(--trg-s1)'));
		// a kind called like an Object.prototype member is a plain kind
		await mount(h, { edges: [{ id: 'k', from: 'a', to: 'b', kind: 'constructor' }, { id: 'k2', from: 'a', to: 'c', kind: 'toString' }], legend: true, edgeKinds: {} });
		await expect(h.stage.locator('.legend').getByRole('button')).toHaveText(['Constructor', 'ToString']);
		await h.stage.locator('.legend').getByRole('button', { name: 'Constructor' }).click();
		expect(await h.val('hiddenEdgeKinds')).toEqual(['constructor']);
		await expect(h.stage.locator('.edge')).toHaveCount(1);
	});
});

test.describe('#409 node categories with colours in the legend', () => {
	const catNodes = [
		node('p1', 0, 0, { category: 0 }),
		node('p2', 0, 100, { category: 0, color: 'rgb(200, 0, 0)' }), // its own colour wins on the canvas, the row keeps the category's
		node('pl', 260, 0, { category: 1 }),
		node('ev', 260, 100, { category: 2, color: 'rgb(0, 99, 0)' }), // every node of category 2 has its own colour: the row shows it
		node('lone', 520, 0, { color: 'teal' }), // a colour without a category has no name, so no row
		node('k', 520, 100, { kind: 'success' })
	];
	const categories = [{ label: 'Person', color: 'rgb(10, 20, 30)' }, 'Place'];
	const stripe = (h: Harness, id: string) => h.stage.locator(`.node[data-id="${id}"]`).evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
	const swatch = (h: Harness, label: string) => h.stage.locator('.legend .lg-item', { hasText: label }).locator('.lg-node').evaluate((el) => getComputedStyle(el).backgroundColor);

	test('a category takes the colour categories gives it, else its palette slot; the legend row shows the colour its nodes are drawn in', async ({ h }) => {
		await h.theme('light');
		await h.mount('Graph', {}, { props: { nodes: catNodes, edges: [], fitOnMount: false, legend: true, categories, minimap: true } });
		expect(await stripe(h, 'p1')).toBe('rgb(10, 20, 30)');
		expect(await stripe(h, 'p2')).toBe('rgb(200, 0, 0)');
		expect(await stripe(h, 'pl')).toBe(S2);
		expect(await stripe(h, 'ev')).toBe('rgb(0, 99, 0)');
		expect(await h.stage.locator('.mmn').first().evaluate((el) => getComputedStyle(el).fill)).toBe('rgb(10, 20, 30)');
		await expect(h.stage.locator('.legend .lg-item')).toHaveText(['Success', 'Person', 'Place', 'Category 3']);
		expect(await swatch(h, 'Person')).toBe('rgb(10, 20, 30)');
		expect(await swatch(h, 'Place')).toBe(S2);
		expect(await swatch(h, 'Category 3')).toBe('rgb(0, 99, 0)');
		await expect(h.stage.locator('.legend [data-category="2"]')).toHaveCount(1);
		// a category whose only node is coloured is still listed (it was left out before #409)
		await h.mount('Graph', {}, { props: { nodes: [node('x', 0, 0, { category: 4, color: 'rgb(1, 1, 1)' })], edges: [], fitOnMount: false, legend: true } });
		await expect(h.stage.locator('.legend .lg-item')).toHaveText(['Category 5']);
		expect(await swatch(h, 'Category 5')).toBe('rgb(1, 1, 1)');
		// categories: false still hides the rows
		await h.mount('Graph', {}, { props: { nodes: catNodes, edges: [], fitOnMount: false, legend: { nodes: { success: 'Done' }, categories: false }, categories } });
		await expect(h.stage.locator('.legend .lg-item')).toHaveText(['Done']);
	});

	test('dark theme: palette slots follow the theme, explicit colours stay', async ({ h }) => {
		await h.mount('Graph', {}, { props: { nodes: catNodes, edges, fitOnMount: false, legend: true, categories, edgeKinds } });
		await h.theme('dark');
		expect(await stripe(h, 'pl')).toBe('rgb(217, 89, 38)'); // dark --trg-s2
		expect(await stripe(h, 'p1')).toBe('rgb(10, 20, 30)');
		expect(await swatch(h, 'Place')).toBe('rgb(217, 89, 38)');
		expect(await h.axe()).toEqual([]);
	});
});

test.describe('colours from app data are checked (safeColor)', () => {
	const stripe = (h: Harness, id: string) => h.stage.locator(`.node[data-id="${id}"]`).evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
	test('every accepted colour form still colours nodes, categories and edge kinds', async ({ h }) => {
		await h.theme('light');
		await h.page.evaluate(() => document.documentElement.style.setProperty('--my-accent', 'rgb(7, 8, 9)'));
		const forms: [string, string][] = [
			['#0a141e', 'rgb(10, 20, 30)'], ['#abc', 'rgb(170, 187, 204)'], ['#0a141e80', 'rgba(10, 20, 30, 0.5)'], ['rebeccapurple', 'rgb(102, 51, 153)'],
			['rgb(1 2 3)', 'rgb(1, 2, 3)'], ['rgba(1, 2, 3, 0.5)', 'rgba(1, 2, 3, 0.5)'], ['hsl(0 100% 50%)', 'rgb(255, 0, 0)'], ['var(--my-accent)', 'rgb(7, 8, 9)'],
			['var(--nope, #000)', 'rgb(0, 0, 0)']
		];
		const ns = forms.map(([c], i) => node(`n${i}`, (i % 5) * 200, Math.floor(i / 5) * 120, { color: c }));
		await h.mount('Graph', {}, { props: { nodes: ns, edges: [], fitOnMount: false } });
		for (const [i, [, want]] of forms.entries()) expect(await stripe(h, `n${i}`), forms[i][0]).toBe(want);
		// oklch, color() and color-mix() keep their own notation in getComputedStyle: compare with the same colour resolved on a plain element
		const modern = ['oklch(60% 0.2 30)', 'lab(50% 40 30)', 'color(display-p3 1 0 0)', 'color-mix(in srgb, #ff0000 50%, #0000ff)', 'light-dark(#ff0000, #0000ff)'];
		await h.mount('Graph', {}, { props: { nodes: [...modern.map((c, i) => node(`m${i}`, i * 200, 0, { color: c })), node('p', 0, 200)], edges: [], fitOnMount: false } });
		for (const [i, c] of modern.entries()) {
			expect(await stripe(h, `m${i}`), c).toBe(await resolve(h, c));
			expect(await stripe(h, `m${i}`), c).not.toBe(await stripe(h, 'p'));
		}
		// categories and edge kinds take the same forms
		await h.mount('Graph', {}, {
			props: {
				nodes: [node('a', 0, 0, { category: 0 }), node('b', 260, 0)], edges: [{ id: 'e1', from: 'a', to: 'b', kind: 'owns' }],
				categories: [{ label: 'Person', color: 'var(--my-accent)' }], edgeKinds: { owns: { color: 'hsl(0 100% 50%)' } }, fitOnMount: false, legend: true
			}
		});
		expect(await stripe(h, 'a')).toBe('rgb(7, 8, 9)');
		expect(await strokeOf(h, 'owns')).toBe('rgb(255, 0, 0)');
		expect(await lineOf(h, 'Owns')).toBe('rgb(255, 0, 0)');
	});
	test('a hostile colour is ignored as if not given: nodes, categories and edge kinds take their default colours and the page is not restyled', async ({ h }) => {
		await h.theme('light');
		const evil = 'red}body{display:none}x{';
		await h.mount('Graph', {}, {
			props: {
				nodes: [node('a', 0, 0, { color: evil }), node('b', 260, 0, { category: 0 }), node('c', 260, 120, { category: 1, color: 'url(https://example.invalid/x)' })],
				edges: [{ id: 'e1', from: 'a', to: 'b', kind: 'owns' }, { id: 'e2', from: 'a', to: 'c', kind: 'parent_of' }],
				edgeKinds: { owns: { color: evil }, parent_of: { color: 'rgb(1, 2, 3)' } },
				categories: [{ label: 'Person', color: 'rgb(0,0,0);background:url(https://example.invalid/y)' }, 'Place'],
				fitOnMount: false, legend: true
			}
		});
		await expect(h.page.locator('body')).toBeVisible();
		const plain = await h.stage.locator('.node[data-id="a"]').evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
		expect(await stripe(h, 'b')).toBe(await resolve(h, 'var(--trg-s1)')); // category 0's slot, its colour refused
		expect(await stripe(h, 'c')).toBe(S2); // category 1's slot, the node's own colour refused
		expect(plain).not.toBe('rgb(255, 0, 0)');
		expect(await strokeOf(h, 'owns')).toBe(await resolve(h, 'var(--trg-s1)')); // first listed kind of your own: slot 1
		expect(await strokeOf(h, 'parent_of')).toBe('rgb(1, 2, 3)');
		expect(await h.page.evaluate(() => [...document.querySelectorAll('style')].some((s) => /display:none|example\.invalid/.test(s.textContent ?? '')))).toBe(false);
	});
});
