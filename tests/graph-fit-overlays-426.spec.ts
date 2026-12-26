import { test, expect, type Harness } from './fixtures';

/**
 * #426: fit() keeps the nodes clear of the legend (or its fold button on a narrow graph) and the minimap, and `autoFit` refits when the app
 * changes the data, the layout or what is hidden, at most once a frame, but not after the graph's own edits.
 */

type Box = { x: number; y: number; width: number; height: number };
const node = (id: string, x: number, y: number, category?: number) => ({ id, label: id, x, y, ...(category == null ? {} : { category }) });
const categories = ['Person', 'Place', 'Event', 'Organisation', 'Artefact', 'Document', 'Ship', 'Battle', 'Treaty', 'Regiment', 'Church', 'School'];
/** A wide row of nodes, one per category, so the legend has a row per category and wraps. */
const row = (n = 12, gap = 230) => Array.from({ length: n }, (_, i) => node(`r${i}`, i * gap, (i % 2) * 40, i));
/** A grid of `cols` x `rows` cards; `cat` gives each its category. */
const grid = (cols: number, rows: number, gapY: number, cat: (i: number) => number) =>
	Array.from({ length: cols * rows }, (_, i) => node(`g${i}`, (i % cols) * 230, Math.floor(i / cols) * gapY, cat(i)));
const chain = (ns: { id: string }[]) => ns.slice(1).map((n, i) => ({ id: `e${i}`, from: ns[i].id, to: n.id, kind: i % 2 ? 'success' : 'neutral' }));

const mount = (h: Harness, width: number, props: Record<string, unknown>, bind: string[] = []) =>
	h.mount('Graph', {}, { width, props: { categories, legend: true, fitOnMount: false, selected: [], hiddenCategories: [], hiddenEdgeKinds: [], ...props }, bind });
const boxes = (h: Harness) => h.stage.locator('.node').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as Box));
const box = async (h: Harness, sel: string) => (await h.stage.locator(sel).boundingBox())!;
const hit = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const fit = (h: Harness) => h.page.evaluate(() => (window as any).__h.call('fit'));
const view = (h: Harness) => h.stage.locator('.trg').evaluate((el) => ['--tx', '--ty', '--k'].map((p) => getComputedStyle(el).getPropertyValue(p).trim()).join(' '));
const frames = (h: Harness) => h.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** Every node is inside the graph and off every overlay. */
async function clear(h: Harness, overlays: string[]) {
	const root = await box(h, '.trg');
	const over = await Promise.all(overlays.map((s) => box(h, s)));
	const ns = await boxes(h);
	expect(ns.length).toBeGreaterThan(0);
	for (const n of ns) {
		expect(n.x).toBeGreaterThanOrEqual(root.x - 0.5);
		expect(n.y).toBeGreaterThanOrEqual(root.y - 0.5);
		expect(n.x + n.width).toBeLessThanOrEqual(root.x + root.width + 0.5);
		expect(n.y + n.height).toBeLessThanOrEqual(root.y + root.height + 0.5);
		for (const o of over) expect(hit(n, o), `node ${JSON.stringify(n)} under overlay ${JSON.stringify(o)}`).toBe(false);
	}
}

test.describe('#426 fit() clears the legend and the minimap', () => {
	for (const pos of ['bottom-right', 'bottom-left'] as const) {
		test(`a wide graph: the nodes go below the legend and above the minimap (${pos})`, async ({ h }) => {
			// a grid the height limits, so the plain fit puts the top row under the legend and a bottom corner under the minimap
			const ns = grid(3, 3, 150, (i) => i);
			await mount(h, 760, { nodes: ns, edges: chain(ns), height: 420, minimap: true, minimapPosition: pos });
			// the legend (a row per category) wraps onto several rows, taller than the fit's 48px padding
			expect((await box(h, '.legend')).height).toBeGreaterThan(60);
			await fit(h);
			await clear(h, ['.legend', '.minimap']);
			expect(await h.axe()).toEqual([]);
		});

		test(`a tall graph: the nodes go beside the legend and the minimap (${pos})`, async ({ h }) => {
			const ns = grid(3, 6, 90, (i) => i % 3);
			await mount(h, 700, { nodes: ns, edges: chain(ns), height: 420, minimap: true, minimapPosition: pos });
			await fit(h);
			await clear(h, ['.legend', '.minimap']);
			// beside the minimap the grid keeps a zoom of about 0.63; above it, it would shrink to 0.44 (222px of height for 506)
			expect(Number((await view(h)).split(' ')[2])).toBeGreaterThan(0.55);
		});
	}

	test('a narrow graph folds the legend: the nodes clear its button, not the closed legend', async ({ h }) => {
		const ns = grid(2, 3, 150, (i) => i);
		await mount(h, 420, { nodes: ns, edges: chain(ns), height: 360, minimapMinWidth: 0, minimap: true });
		await expect(h.stage.locator('.lg-toggle')).toBeVisible();
		await expect(h.stage.locator('.legend')).toBeHidden();
		await fit(h);
		await clear(h, ['.lg-toggle', '.minimap']);
		expect(await h.axe()).toEqual([]);
	});

	test('the fit button and the 0 key use the same room; with no overlays the fit is as before (centred, 48px in)', async ({ h }) => {
		const ns = grid(3, 3, 150, (i) => i);
		await mount(h, 760, { nodes: ns, edges: chain(ns), height: 420, minimap: true });
		await h.stage.getByRole('button', { name: 'Fit to view' }).click();
		await clear(h, ['.legend', '.minimap']);
		const v = await view(h);
		await h.stage.getByRole('button', { name: 'Zoom in' }).click();
		await h.stage.locator('.trg').press('0');
		expect(await view(h)).toBe(v);

		const r = row();
		await mount(h, 760, { nodes: r, edges: chain(r), height: 420, legend: false });
		await fit(h);
		const root = await box(h, '.trg');
		const xs = (await boxes(h)).flatMap((b) => [b.x, b.x + b.width]);
		// the width limits this row: 48px in on both sides of the border box (the canvas starts inside the 1px border, so 49 and 47)
		expect(Math.min(...xs) - root.x).toBeCloseTo(48 + 1, 0);
		expect(root.x + root.width - Math.max(...xs)).toBeCloseTo(48 - 1, 0);
	});
});

test.describe('#426 autoFit', () => {
	const far = () => [node('a', 4000, 3000, 0), node('b', 4300, 3000, 1), node('c', 4600, 3200, 2)];

	test('off (the default): new data leaves the view alone', async ({ h }) => {
		const ns = row(3);
		await mount(h, 800, { nodes: ns, edges: [], height: 360, fitOnMount: true }, ['nodes', 'hiddenCategories']);
		const before = await view(h);
		await h.set('nodes', far());
		await frames(h);
		expect(await view(h)).toBe(before);
		await h.set('hiddenCategories', [0]);
		await frames(h);
		expect(await view(h)).toBe(before);
	});

	test('on: new data, a hidden category or edge kind, the layout and the direction refit the view', async ({ h }) => {
		const ns = row(3);
		await mount(h, 800, { nodes: ns, edges: chain(ns), height: 360, autoFit: true, fitOnMount: true }, ['nodes', 'hiddenCategories', 'hiddenEdgeKinds', 'layout', 'direction']);
		const zoomIn = () => h.stage.getByRole('button', { name: 'Zoom in' }).click();
		const fitted = async () => { await frames(h); await clear(h, ['.legend']); };

		await h.set('nodes', far());
		await fitted();
		const v1 = await view(h);

		// the legend's own toggle refits too (b is in the middle, so the fit is the same as before the zoom)
		await zoomIn();
		expect(await view(h)).not.toBe(v1);
		await h.stage.locator('.legend').getByRole('button', { name: 'Place' }).click();
		await fitted();
		expect(await view(h)).toBe(v1);

		for (const [key, value] of [['hiddenCategories', []], ['hiddenEdgeKinds', ['neutral']], ['direction', 'TB'], ['layout', 'force']] as const) {
			await zoomIn();
			const zoomed = await view(h);
			await h.set(key, value);
			await frames(h);
			expect(await view(h), key).not.toBe(zoomed);
			await clear(h, ['.legend']);
		}
	});

	test('several changes in one frame make one fit', async ({ h }) => {
		await mount(h, 800, { nodes: row(3), edges: [], height: 360, autoFit: true }, ['nodes', 'hiddenCategories', 'hiddenEdgeKinds']);
		const fits = await h.page.evaluate(async (next) => {
			const raf = window.requestAnimationFrame;
			let n = 0;
			window.requestAnimationFrame = (cb) => { if (String(cb).includes('fitFrame')) n++; return raf.call(window, cb); };
			try {
				const w = window as any;
				w.__h.set('nodes', next);
				await Promise.resolve();
				w.__h.set('hiddenCategories', [1]);
				w.__h.set('hiddenEdgeKinds', ['neutral']);
				await new Promise((r) => setTimeout(r));
				await new Promise((r) => raf(() => raf(r)));
				return n;
			} finally { window.requestAnimationFrame = raf; }
		}, far());
		expect(fits).toBe(1);
	});

	test("the graph's own edits leave the view alone: a drag, a keyboard move, a connection, a delete", async ({ h }) => {
		const ns = [node('a', 0, 0), node('b', 300, 0), node('c', 600, 120)];
		await mount(h, 900, { nodes: ns, edges: [{ id: 'ab', from: 'a', to: 'b' }], height: 420, autoFit: true, legend: false, fitOnMount: true }, ['nodes', 'edges', 'selected', 'selectedEdge']);
		const before = await view(h);
		const still = async () => { await frames(h); expect(await view(h)).toBe(before); };

		const c = (await box(h, '.node[data-id="c"]'))!;
		await h.page.mouse.move(c.x + 40, c.y + 20);
		await h.page.mouse.down();
		await h.page.mouse.move(c.x + 200, c.y + 140, { steps: 5 });
		await h.page.mouse.up();
		await expect.poll(async () => (await h.val('nodes')).find((n: { id: string }) => n.id === 'c').x).not.toBe(600);
		await still();

		await h.set('selected', ['b']);
		await h.stage.locator('.trg').focus();
		await h.page.keyboard.press('ArrowDown');
		await expect.poll(async () => (await h.val('nodes')).find((n: { id: string }) => n.id === 'b').y).toBe(8);
		await still();

		// a connection: drag from a's output port to c's input port
		const out = (await box(h, '.node[data-id="a"] .port[data-connectable]'))!;
		const inn = (await box(h, '.node[data-id="c"] [data-port-in]'))!;
		await h.page.mouse.move(out.x + out.width / 2, out.y + out.height / 2);
		await h.page.mouse.down();
		await h.page.mouse.move(inn.x + inn.width / 2, inn.y + inn.height / 2, { steps: 6 });
		await h.page.mouse.up();
		await expect.poll(async () => (await h.val('edges')).length).toBe(2);
		await still();

		await h.set('selectedEdge', 'ab');
		await h.set('selected', []);
		await h.stage.locator('.trg').focus();
		await h.page.keyboard.press('Delete');
		await expect.poll(async () => (await h.val('edges')).length).toBe(1);
		await still();

		await h.set('selected', ['c']);
		await h.page.keyboard.press('Delete');
		await expect.poll(async () => (await h.val('nodes')).length).toBe(2);
		await still();

		// the app's own change after them still refits
		await h.set('nodes', far());
		await frames(h);
		expect(await view(h)).not.toBe(before);
	});

	test('turned off and on again it starts from the current values; a graph gone before the frame does not fit', async ({ h }) => {
		await mount(h, 800, { nodes: row(3), edges: [], height: 360, autoFit: true, fitOnMount: true }, ['nodes', 'autoFit']);
		const before = await view(h);
		await h.set('autoFit', false);
		await h.set('nodes', far());
		await frames(h);
		expect(await view(h)).toBe(before);
		await h.set('autoFit', true);
		await frames(h);
		expect(await view(h)).toBe(before);
		await h.set('nodes', row(2));
		await frames(h);
		expect(await view(h)).not.toBe(before);

		// taken out of the page (not unmounted) before the frame: the queued fit is skipped, and the view stays
		const kept = await view(h);
		await h.page.evaluate(async (next) => {
			const w = window as any;
			const g = document.querySelector('#stage .trg')!, at = g.parentElement!;
			w.__h.set('nodes', next);
			await Promise.resolve();
			g.remove();
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
			at.append(g);
		}, row(3));
		expect(await view(h)).toBe(kept);

		// unmounted in the same frame as the change: the queued fit is dropped, without an error
		await h.page.evaluate(async (next) => {
			const w = window as any;
			w.__h.set('nodes', next);
			await Promise.resolve();
			w.__h.clear();
			await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
		}, far());
		expect(h.errors).toEqual([]);
	});
});

test.describe('#426 review: what autoFit counts as the app changing the data, and fit() edge cases', () => {
	const far = () => [node('a', 4000, 3000, 0), node('b', 4300, 3000, 1), node('c', 4600, 3200, 2)];
	const zoomIn = (h: Harness) => h.stage.getByRole('button', { name: 'Zoom in' }).click();

	test('a card that grows and pushes the one below leaves a zoom the user chose alone', async ({ h }) => {
		// a column of cards 80px apart: one that grows taller than that covers the next, and the graph makes room
		const ns = [node('a', 0, 0), node('b', 0, 80), node('c', 0, 160)];
		await mount(h, 800, { nodes: ns, edges: [], height: 420, autoFit: true, fitOnMount: true, legend: false }, ['nodes']);
		await zoomIn(h);
		const zoomed = await view(h);
		await h.page.evaluate(() => { const s = document.createElement('style'); s.id = 'grow-426'; s.textContent = '#stage .trg .node .content { min-height: 180px !important; }'; document.head.append(s); });
		try {
			await expect.poll(async () => (await h.val('nodes')).find((n: { id: string }) => n.id === 'b').y).toBeGreaterThan(80);
			await frames(h);
			expect(await view(h)).toBe(zoomed);
		} finally {
			await h.page.evaluate(() => document.getElementById('grow-426')?.remove());
		}
	});

	test('fitOnMount={false}: a mount that lays out (force) or makes room for a card that grew does not fit either', async ({ h }) => {
		// force: the mount lays the nodes out
		await mount(h, 800, { nodes: row(4), edges: chain(row(4)), height: 360, autoFit: true, fitOnMount: false, legend: false, layout: 'force' }, ['nodes']);
		await frames(h);
		await frames(h);
		expect(await view(h)).toBe('0px 0px 1');
		// layered, with cards that come out taller than their 56px estimate: the mount pushes the lower ones down
		await h.page.evaluate(() => { const s = document.createElement('style'); s.id = 'grow-426'; s.textContent = '#stage .trg .node .content { min-height: 180px !important; }'; document.head.append(s); });
		try {
			await mount(h, 800, { nodes: [node('a', 0, 0), node('b', 0, 80)], edges: [], height: 360, autoFit: true, fitOnMount: false, legend: false }, ['nodes']);
			await expect.poll(async () => (await h.val('nodes')).find((n: { id: string }) => n.id === 'b').y).toBeGreaterThan(80);
			await frames(h);
			expect(await view(h)).toBe('0px 0px 1');
		} finally {
			await h.page.evaluate(() => document.getElementById('grow-426')?.remove());
		}
	});

	test('an app change in the same tick as an own edit still refits', async ({ h }) => {
		const ns = [node('a', 0, 0), node('b', 300, 0)];
		await mount(h, 800, { nodes: ns, edges: [], height: 360, autoFit: true, fitOnMount: true, legend: false, selected: ['b'] }, ['nodes', 'selected']);
		await zoomIn(h);
		const zoomed = await view(h);
		await h.page.evaluate((next) => {
			const g = document.querySelector('#stage .trg')!;
			// a keyboard move (the graph's own edit), then the app's new data, before anything flushes
			g.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
			(window as any).__h.set('nodes', next);
		}, far());
		await frames(h);
		expect(await view(h)).not.toBe(zoomed);
		await clear(h, []);
	});

	test('an app that stores the edit and hands back a copy (same ids, positions and sizes) does not refit; a real change does', async ({ h }) => {
		const ns = [node('a', 0, 0), node('b', 300, 0)];
		await mount(h, 800, { nodes: ns, edges: [{ id: 'ab', from: 'a', to: 'b' }], height: 360, autoFit: true, fitOnMount: true, legend: false, selected: ['b'] }, ['nodes', 'edges', 'selected']);
		await zoomIn(h);
		const zoomed = await view(h);
		await h.stage.locator('.trg').focus();
		await h.page.keyboard.press('ArrowDown');
		await expect.poll(async () => (await h.val('nodes')).find((n: { id: string }) => n.id === 'b').y).toBe(8);
		// the round trip through a store: new arrays (new objects too) with the same content
		await h.page.evaluate(() => {
			const w = window as any, v = w.__h.state().vals;
			w.__h.set('nodes', v.nodes.map((n: object) => ({ ...n })));
			w.__h.set('edges', v.edges.map((e: object) => ({ ...e })));
		});
		await frames(h);
		expect(await view(h)).toBe(zoomed);
		// a copy of what was there before any edit is no change either
		await h.page.evaluate(() => { const w = window as any; w.__h.set('nodes', w.__h.state().vals.nodes.map((n: object) => ({ ...n }))); });
		await frames(h);
		expect(await view(h)).toBe(zoomed);
		// the same ids at new positions, and new edges, are
		await h.set('nodes', [node('a', 2000, 2000), node('b', 2600, 2400)]);
		await frames(h);
		expect(await view(h)).not.toBe(zoomed);
		await zoomIn(h);
		const again = await view(h);
		await h.set('edges', [{ id: 'ba', from: 'b', to: 'a' }]);
		await frames(h);
		expect(await view(h)).not.toBe(again);
	});

	test('fitOnMount on a graph narrower than minimapMinWidth: no room is kept for a minimap that is not drawn', async ({ h }) => {
		const ns = grid(2, 3, 150, (i) => i);
		await mount(h, 400, { nodes: ns, edges: chain(ns), height: 360, legend: false, minimap: true, fitOnMount: true });
		await expect(h.stage.locator('.minimap')).toHaveCount(0);
		const mounted = await view(h);
		await fit(h);
		expect(await view(h)).toBe(mounted);
		// and a wide one keeps clear of it from the mount fit on
		await mount(h, 900, { nodes: ns, edges: chain(ns), height: 360, legend: false, minimap: true, fitOnMount: true });
		await expect(h.stage.locator('.minimap')).toHaveCount(1);
		await clear(h, ['.minimap']);
	});

	test('an overlay moved out of the graph is not avoided, also within its gap of the edge', async ({ h }) => {
		// no padding, so only the overlays' 8px gap would keep the nodes from the edge
		const fit0 = () => h.page.evaluate(() => (window as any).__h.call('fit', 0));
		const ns = grid(3, 3, 150, (i) => i);
		await mount(h, 760, { nodes: ns, edges: chain(ns), height: 420, legend: false });
		await fit0();
		const plain = await view(h);
		await mount(h, 760, { nodes: ns, edges: chain(ns), height: 420, legendAttrs: { class: 'away-426' } });
		// the legend sits 2px above the graph: outside it, but nearer than the gap an overlay keeps
		await h.page.evaluate(() => { const s = document.createElement('style'); s.id = 'away-426'; s.textContent = '#stage .trg .legend.away-426 { top: auto !important; bottom: calc(100% + 2px) !important; }'; document.head.append(s); });
		try {
			const [g, l] = [await box(h, '.trg'), await box(h, '.legend')];
			expect(l.y + l.height).toBeLessThan(g.y);
			await fit0();
			expect(await view(h)).toBe(plain);
		} finally {
			await h.page.evaluate(() => document.getElementById('away-426')?.remove());
		}
	});

	test('a graph smaller than the padding and the overlays: the zoom is the smallest, positive, and the nodes stay centred', async ({ h }) => {
		const ns = grid(3, 3, 150, (i) => i);
		await mount(h, 260, { nodes: ns, edges: chain(ns), height: 70, minimap: true, minimapMinWidth: 0 });
		await fit(h);
		const [tx, ty, k] = (await view(h)).split(' ').map(parseFloat);
		expect(k).toBe(0.2);
		expect(Number.isFinite(tx) && Number.isFinite(ty)).toBe(true);
		expect(h.errors).toEqual([]);
	});
});
