import { test, expect, type Harness } from './fixtures';

/** #387: a card drawn taller than the layout knew (a wrapping label, a tall `body`) never covers the one below it, and nothing else moves. */

type N = { id: string; x: number; y: number; label: string; height?: number; [k: string]: unknown };
type E = { id: string; from: string; to: string; type?: string };
const LONG = 'A step whose title is long enough to wrap onto a second line';
/** `root` with three children, the first with a long label. */
const graph = (over: Record<string, Partial<N>> = {}): { nodes: N[]; edges: E[] } => ({
	nodes: ['root', 'a', 'b', 'c'].map((id) => ({ id, x: 0, y: 0, label: id === 'a' ? LONG : id.toUpperCase(), ...over[id] })),
	edges: ['a', 'b', 'c'].map((id) => ({ id: `e-${id}`, from: 'root', to: id, type: 'straight' }))
});
const layout = (h: Harness, g: { nodes: N[]; edges: E[] }, opts = {}, fn = 'autoLayout'): Promise<N[]> => h.lib(`graphLayout.${fn}`, g.nodes, g.edges, opts);
/** The cards as drawn, in graph units, top to bottom. */
const cards = (h: Harness) => h.stage.locator('.node').evaluateAll((els) => els.map((el) => {
	const e = el as HTMLElement;
	return { id: e.dataset.id!, x: parseFloat(e.style.left), y: parseFloat(e.style.top), w: e.offsetWidth, h: e.offsetHeight, text: (e.querySelector('.content') as HTMLElement | null)?.offsetHeight ?? 0 };
}).sort((p, q) => p.y - q.y));
type Card = Awaited<ReturnType<typeof cards>>[number];
const overlaps = (cs: Card[]) => cs.flatMap((p, i) => cs.slice(i + 1).filter((q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h).map((q) => `${p.id}/${q.id}`));
const clipped = (cs: Card[]) => cs.filter((c) => c.text > c.h).map((c) => c.id);
/** A `body` this tall in node `id`, as an app's own markup would be. Before the mount, like an app's stylesheet. */
const tallBody = (h: Harness, px: number, id = 'a') => h.page.evaluate(([px, id]) => {
	const st = document.getElementById('body387') ?? document.head.appendChild(Object.assign(document.createElement('style'), { id: 'body387' }));
	st.textContent = `.node[data-id="${id}"] [data-testid="body-extra"] { display: block; height: ${px}px; }`;
}, [px, id] as const);
const mount = (h: Harness, g: { nodes: N[]; edges: E[] }, combo = {}, props = {}) => h.mount('Graph', { body: true, ...combo }, { props: { ...g, height: 500, ...props } });
/** Every edge ends on the middle of the side of the cards it joins. */
const edgesMeet = async (h: Harness, edges: E[]) => {
	const by = new Map((await cards(h)).map((c) => [c.id, c]));
	for (const [i, e] of edges.entries()) {
		const d = (await h.stage.locator('.edge .line').nth(i).getAttribute('d'))!;
		const [x1, y1, x2, y2] = d.match(/-?[\d.]+/g)!.map(Number), p = by.get(e.from)!, q = by.get(e.to)!;
		expect([x1, y1], e.id).toEqual([p.x + p.w, expect.closeTo(p.y + p.h / 2, 0)]);
		expect([x2, y2], e.id).toEqual([q.x, expect.closeTo(q.y + q.h / 2, 0)]);
	}
};

test.describe('#387 the pure layouts', () => {
	test('labelLines spaces a node by the height its label wraps to and leaves `height` unset; without it every layout is as it was', async ({ h }) => {
		const long = { a: { label: LONG, subtitle: 'and a subtitle that needs two lines too' } };
		const at = async (g: { nodes: N[]; edges: E[] }, opts = {}) => Object.fromEntries((await layout(h, g, opts)).map((n) => [n.id, n]));
		const one = await at(graph({ a: { label: 'A' } })), two = await at(graph(long), { labelLines: 2 }), flat = await at(graph(long), { labelLines: 1 });
		expect(await at(graph(long))).toEqual({ ...one, a: { ...one.a, ...long.a } }); // it cannot know whether the app draws the node itself
		expect(one.b.y - one.a.y).toBe(56 + 28);
		expect(two.b.y - two.a.y).toBe(88 + 28); // 2 x 18 + 2 x 16 + 20
		expect(flat.b.y - flat.a.y).toBe(56 + 28);
		expect(two.a).not.toHaveProperty('height');
		expect((await at(graph({ a: { ...long.a, height: 60 } }), { labelLines: 2 })).b.y - 60 - 28).toBe((await at(graph({ a: { ...long.a, height: 60 } }), { labelLines: 2 })).a.y); // an own height wins
		for (const fn of ['forceLayout', 'radialLayout']) expect((await layout(h, graph(long), { labelLines: 2 }, fn)).every((n) => !('height' in n)), fn).toBe(true);
	});

	test('positions made by autoLayout before the mount do not overlap once drawn', async ({ h }) => {
		const g = graph({ a: { subtitle: 'and a subtitle that needs two lines too' } });
		await mount(h, { ...g, nodes: await layout(h, g) }, { body: false });
		const cs = await cards(h);
		expect(overlaps(cs)).toEqual([]);
		expect(clipped(cs)).toEqual([]);
		await edgesMeet(h, g.edges);
	});
});

test.describe('#387 measured cards', () => {
	test('a body taller than the estimate grows its card and moves the cards below it, edges and bound nodes included', async ({ h }) => {
		await tallBody(h, 120);
		const g = graph(), nodes = await layout(h, g);
		await mount(h, { ...g, nodes });
		const cs = await cards(h), a = cs.find((c) => c.id === 'a')!;
		expect(a.h).toBeGreaterThan(150);
		expect(clipped(cs)).toEqual([]);
		expect(overlaps(cs)).toEqual([]);
		// the column keeps its gap and its order; what is above or beside it stays
		const col = cs.filter((c) => c.id !== 'root');
		expect(col.map((c) => c.id)).toEqual(['a', 'b', 'c']);
		for (let i = 1; i < 3; i++) expect(col[i].y - (col[i - 1].y + col[i - 1].h)).toBeCloseTo(28, 0);
		for (const id of ['root', 'a']) expect(cs.find((c) => c.id === id)!.y).toBe(nodes.find((n) => n.id === id)!.y);
		await edgesMeet(h, g.edges);
		expect(Object.fromEntries((await h.val('nodes')).map((n: N) => [n.id, n.y]))).toEqual(Object.fromEntries(cs.map((c) => [c.id, c.y])));
	});

	test('it happens before the first paint and only once: no frame shows the old positions, and nothing moves afterwards', async ({ h }) => {
		await tallBody(h, 120);
		const g = graph();
		await h.page.evaluate(() => {
			const seen: string[] = ((window as any).__frames = []);
			const tick = () => { const c = document.querySelector('.node[data-id="c"]') as HTMLElement | null; if (c) seen.push(c.style.top); if (seen.length < 40) requestAnimationFrame(tick); };
			requestAnimationFrame(tick);
		});
		await mount(h, { ...g, nodes: await layout(h, g) });
		await h.page.waitForFunction(() => (window as any).__frames.length >= 40);
		expect(new Set(await h.page.evaluate(() => (window as any).__frames)).size).toBe(1);
	});

	test('a card that grows later makes room then; a smaller one moves nothing', async ({ h }) => {
		await tallBody(h, 10);
		const g = graph();
		await mount(h, { ...g, nodes: await layout(h, g) });
		const before = await cards(h);
		await tallBody(h, 150);
		await expect.poll(async () => overlaps(await cards(h))).toEqual([]);
		await expect.poll(async () => (await cards(h)).find((c) => c.id === 'b')!.y).toBeGreaterThan(before.find((c) => c.id === 'b')!.y + 60);
		await edgesMeet(h, g.edges);
		const grown = await cards(h);
		await tallBody(h, 10);
		await h.settle(200);
		expect((await cards(h)).map((c) => [c.id, c.y])).toEqual(grown.map((c) => [c.id, c.y]));
	});

	test('a node the user dropped stays where it was put', async ({ h }) => {
		await tallBody(h, 10);
		const g = graph();
		await mount(h, { ...g, nodes: await layout(h, g) }, { editable: true });
		const b = h.stage.locator('.node[data-id="b"]'), box = (await b.boundingBox())!;
		await h.page.mouse.move(box.x + 20, box.y + 12);
		await h.page.mouse.down();
		await h.page.mouse.move(box.x + 30, box.y + 20, { steps: 4 });
		await h.page.mouse.up();
		const put = (await h.val('nodes')).find((n: N) => n.id === 'b');
		const c0 = (await cards(h)).find((c) => c.id === 'c')!.y;
		await tallBody(h, 150);
		await expect.poll(async () => (await cards(h)).find((c) => c.id === 'c')!.y).toBeGreaterThan(c0);
		expect((await h.val('nodes')).find((n: N) => n.id === 'b')).toMatchObject({ x: put.x, y: put.y });
	});

	test('positions the app sets again, and the Auto layout button, use the measured heights', async ({ h }) => {
		await tallBody(h, 120);
		const g = graph();
		await mount(h, { ...g, nodes: await layout(h, g) }, { editable: true });
		// e.g. a filter that lays its result out afresh
		await h.set('nodes', await layout(h, g));
		await h.settle();
		expect(overlaps(await cards(h))).toEqual([]);
		await h.stage.getByRole('button', { name: 'Auto layout' }).click();
		await h.settle(200);
		const cs = await cards(h);
		expect(overlaps(cs)).toEqual([]);
		expect(clipped(cs)).toEqual([]);
		await edgesMeet(h, g.edges);
	});

	test('positions without an overlap are the app\'s: a tight gap under a tall card is not widened, and nothing is written to `nodes`', async ({ h }) => {
		await tallBody(h, 120);
		const g = graph({ root: { x: 400 } });
		await mount(h, g);
		const tall = (await cards(h)).find((c) => c.id === 'a')!.h;
		const saved = graph({ root: { x: 400 }, b: { y: tall + 2 }, c: { y: tall + 68 } });
		await mount(h, saved, {}, { editable: true });
		expect((await cards(h)).find((c) => c.id === 'a')!.h).toBe(tall);
		const w0 = (await h.state()).writes.nodes ?? 0;
		expect(await h.val('nodes')).toEqual(saved.nodes);
		await h.settle(200);
		expect((await h.state()).writes.nodes ?? 0).toBe(w0);
		// one pixel of overlap, and only the covered card moves
		await h.set('nodes', graph({ root: { x: 400 }, b: { y: tall - 1 }, c: { y: tall + 200 } }).nodes);
		await h.settle();
		const at = Object.fromEntries((await h.val('nodes')).map((n: N) => [n.id, n.y]));
		expect(at).toEqual({ root: 0, a: 0, b: tall + 28, c: tall + 200 });
	});

	for (const cancelled of [false, true])
		test(`a card that grows while a node is dragged makes room when the drag ends${cancelled ? ', also when it is cancelled' : ''}`, async ({ h }) => {
			await tallBody(h, 10);
			const g = graph();
			await mount(h, { ...g, nodes: await layout(h, g) }, { editable: true });
			const c0 = (await cards(h)).find((c) => c.id === 'c')!.y;
			const box = (await h.stage.locator('.node[data-id="root"]').boundingBox())!;
			await h.page.mouse.move(box.x + 20, box.y + 12);
			await h.page.mouse.down();
			await h.page.mouse.move(box.x + 30, box.y + 40, { steps: 4 });
			await tallBody(h, 150);
			await h.settle(150);
			expect((await cards(h)).find((c) => c.id === 'c')!.y).toBe(c0); // not under the pointer
			if (cancelled) await h.stage.locator('.node[data-id="root"]').evaluate((el) => el.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1 })));
			else await h.page.mouse.up();
			await h.settle(150);
			if (cancelled) await h.page.mouse.up();
			const cs = await cards(h);
			expect(overlaps(cs)).toEqual([]);
			expect(cs.find((c) => c.id === 'c')!.y).toBeGreaterThan(c0);
		});

	test('direction="TB": a rank moves as one, with the ranks below it, and the gap between them stays', async ({ h }) => {
		await tallBody(h, 200);
		const g = graph();
		g.nodes.push({ id: 'd', x: 0, y: 0, label: 'D' });
		g.edges.push({ id: 'e-d', from: 'c', to: 'd', type: 'straight' });
		g.nodes.push({ id: 'd2', x: 0, y: 0, label: 'D2' });
		g.edges.push({ id: 'e-d2', from: 'a', to: 'd2', type: 'straight' });
		const nodes = await layout(h, g, { direction: 'TB' });
		await mount(h, { ...g, nodes }, {}, { direction: 'TB' });
		const by = new Map((await cards(h)).map((c) => [c.id, c])), was = new Map(nodes.map((n) => [n.id, n.y]));
		const grew = by.get('a')!.h - 56;
		expect(grew).toBeGreaterThan(150);
		for (const id of ['root', 'a', 'b', 'c']) expect(by.get(id)!.y, id).toBe(was.get(id));
		for (const id of ['d', 'd2']) expect(by.get(id)!.y, id).toBe(was.get(id)! + grew); // d is not under the tall card
		// a card that only comes closer to the next rank moves nothing
		await tallBody(h, 60);
		await mount(h, { ...g, nodes }, {}, { direction: 'TB' });
		expect(Object.fromEntries((await h.val('nodes')).map((n: N) => [n.id, n.y]))).toEqual(Object.fromEntries(was));
	});

	test('what counts is how a node is drawn: a `type` without a renderer is a default card; nodes the app draws keep their places', async ({ h }) => {
		const long = { label: LONG, subtitle: 'and a subtitle that needs two lines too', type: 'unknown' };
		const typed = graph({ a: long }), nodes = await layout(h, typed);
		await mount(h, { ...typed, nodes }, { body: false });
		const cs = await cards(h);
		expect(cs.find((c) => c.id === 'a')!.h).toBe(88);
		expect(overlaps(cs)).toEqual([]);
		// the same data drawn by the app's own `node` snippet
		await mount(h, { ...typed, nodes }, { body: false, node: true });
		await expect(h.stage.getByTestId('default-custom').first()).toBeVisible();
		expect(await h.val('nodes')).toEqual(nodes);
	});

	test('an own `height` is kept, and cards the app overlaps on purpose are left alone', async ({ h }) => {
		await tallBody(h, 120);
		const own = graph({ a: { height: 60 } }), nodes = await layout(h, own);
		await mount(h, { ...own, nodes });
		expect((await cards(h)).map((c) => [c.id, c.y]).sort()).toEqual(nodes.map((n) => [n.id, n.y]).sort());
		expect((await cards(h)).find((c) => c.id === 'a')!.h).toBe(60);
		const stack = graph({ root: { x: 400 }, a: { y: 0 }, b: { y: 20 }, c: { y: 40 } });
		await mount(h, stack);
		expect((await cards(h)).filter((c) => c.id !== 'root').map((c) => c.y)).toEqual([0, 20, 40]);
	});
});

test.describe('#387 the height estimate', () => {
	const est = (h: Harness, n: object, lines?: number) => h.lib<number>('graphCard.cardHeight', n, lines);
	test('a word longer than the line breaks over as many lines as it needs, after the words before it', async ({ h }) => {
		// a 180px card fits 20 label characters a line: 18px a line, 20px of padding
		expect(await est(h, { id: 'a', label: 'a'.repeat(70) }, 5)).toBe(4 * 18 + 20); // 20 + 20 + 20 + 10
		expect(await est(h, { id: 'a', label: 'a'.repeat(40) }, 5)).toBe(56); // exactly two lines: at least NODE_H
		expect(await est(h, { id: 'a', label: `hi ${'a'.repeat(45)} ok` }, 5)).toBe(4 * 18 + 20); // "hi", then 20 + 20 + 5 and " ok" on the last line
		expect(await est(h, { id: 'a', label: `${'a'.repeat(20)} b` }, 5)).toBe(56);
	});
	test('a narrow card and its subtitle; no label; the estimates stay right past the cache size', async ({ h }) => {
		// 104px: 10 label characters a line, 11 subtitle ones
		expect(await est(h, { id: 'a', label: 'abcdefghij klm', subtitle: 'x', width: 104 })).toBe(2 * 18 + 16 + 20);
		expect(await est(h, { id: 'a' })).toBe(56);
		const many = await h.page.evaluate(() => {
			const f = (window as any).__h.lib.graphCard.cardHeight;
			const before = f({ id: 'a', label: 'a'.repeat(70) }, 5);
			for (let i = 0; i < 2100; i++) f({ id: 'n', label: `node ${i}` });
			return [before, f({ id: 'a', label: 'a'.repeat(70) }, 5), f({ id: 'n', label: 'node 7' })];
		});
		expect(many).toEqual([92, 92, 56]);
	});
});
