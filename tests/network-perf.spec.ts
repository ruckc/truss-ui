import { test, expect, type Harness } from './fixtures';

/**
 * #447: the canvas renderer keeps pan and zoom smooth on a large chart: 5,000 entities and 10,000 links (src/harness/network-fixtures.ts,
 * `large`). Every frame is reported as a User Timing measure (`truss-network:frame`); this collects them over scripted pans and zooms at
 * three levels of detail and checks the frame time. The budget is the 60 Hz frame (16.7 ms) at the 95th percentile, measured on the
 * shared CI runners with headroom: a software-rendered headless Chromium on a busy machine is the slowest place this runs.
 */
const BUDGET_P95 = 16.7;

async function frames(h: Harness, steps: (i: number) => { dx?: number; dy?: number; zoom?: boolean }, n: number) {
	return h.page.evaluate(async ([count, stepsSrc]) => {
		const step = new Function(`return (${stepsSrc})`)() as (i: number) => { dx?: number; dy?: number; zoom?: boolean };
		const canvas = document.querySelector('#stage canvas') as HTMLCanvasElement;
		const r = canvas.getBoundingClientRect();
		const got: number[] = [];
		const obs = new PerformanceObserver((list) => { for (const e of list.getEntries()) if (e.name === 'truss-network:frame') got.push(e.duration); });
		obs.observe({ entryTypes: ['measure'] });
		const raf = () => new Promise((res) => requestAnimationFrame(() => res(null)));
		await raf();
		for (let i = 0; i < count; i++) {
			const s = step(i);
			const init = { bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
			if (s.zoom) canvas.dispatchEvent(new WheelEvent('wheel', { ...init, deltaY: s.dy ?? 0 }));
			else canvas.dispatchEvent(new WheelEvent('wheel', { ...init, shiftKey: true, deltaY: s.dx ?? 0 }));
			await raf();
		}
		await raf();
		obs.disconnect();
		return got;
	}, [n, steps.toString()] as const);
}

/** Frame times while one entity is dragged with synthetic pointer events, one move an animation frame. */
async function dragFrames(h: Harness, id: string, n: number) {
	return h.page.evaluate(async ([count, target]) => {
		const w = window as any;
		const e = w.__h.call('position', target) as { x: number; y: number };
		const at = w.__h.call('toClient', { x: e.x + 8, y: e.y + 8 }) as { x: number; y: number };
		const canvas = document.querySelector('#stage canvas') as HTMLCanvasElement;
		const got: number[] = [];
		const obs = new PerformanceObserver((list) => { for (const m of list.getEntries()) if (m.name === 'truss-network:frame') got.push(m.duration); });
		obs.observe({ entryTypes: ['measure'] });
		const raf = () => new Promise((res) => requestAnimationFrame(() => res(null)));
		const fire = (type: string, dx: number) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: 'mouse', button: 0, buttons: 1, clientX: at.x + dx, clientY: at.y + dx / 2 }));
		fire('pointerdown', 0);
		await raf();
		for (let i = 1; i <= count; i++) {
			fire('pointermove', i * 3);
			await raf();
		}
		fire('pointerup', count * 3);
		await raf();
		obs.disconnect();
		return got.slice(1);
	}, [n, id] as const);
}

/** Milliseconds from handing the chart a fully changed document to the end of the next frame, `rounds` times. */
async function changedDocument(h: Harness, rounds: number) {
	return h.page.evaluate(async (n) => {
		const w = window as any;
		const raf = () => new Promise((res) => requestAnimationFrame(() => res(null)));
		const out: number[] = [];
		for (let r = 1; r <= n; r++) {
			await raf();
			const t0 = performance.now();
			w.__h.call('touchAll');
			await raf();
			out.push(performance.now() - t0);
		}
		return out;
	}, rounds);
}

const stats = (xs: number[]) => {
	const s = [...xs].sort((a, b) => a - b);
	const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
	return { n: s.length, median: +q(0.5).toFixed(2), p95: +q(0.95).toFixed(2), max: +s[s.length - 1].toFixed(2) };
};

test('5,000 entities and 10,000 links pan and zoom within the frame budget at every level of detail', async ({ h }) => {
	test.setTimeout(180_000);
	await h.stage.evaluate((el) => { (el as HTMLElement).style.height = '800px'; });
	await h.mount('NetworkPerf', {}, { width: 1100 });
	await expect(h.stage.locator('canvas')).toHaveCount(1);
	const report: Record<string, ReturnType<typeof stats>> = {};
	// detailed: zoom 1, labels, rows and full icons on screen
	report.detail = stats(await frames(h, (i) => ({ dx: i % 20 < 10 ? 40 : -40 }), 60));
	// middle: zoom about 0.5 (labels, no rows)
	await h.page.evaluate(() => (window as any).__h.call('zoomTo', 0.55));
	report.middle = stats(await frames(h, (i) => ({ dx: i % 20 < 10 ? 60 : -60 }), 60));
	// overview: the whole chart in view, everything simplified
	await h.page.evaluate(() => (window as any).__h.call('fit', undefined, { animate: false }));
	report.overview = stats(await frames(h, (i) => ({ dx: i % 20 < 10 ? 80 : -80 }), 60));
	// zooming in and out through the levels
	report.zoom = stats(await frames(h, (i) => ({ zoom: true, dy: i < 30 ? -60 : 60 }), 60));
	// dragging an entity at overview zoom: the overview layer stays as it is, the dragged item is drawn on top
	await h.page.evaluate(() => (window as any).__h.call('fit', undefined, { animate: false }));
	await h.set('selection', ['n0']);
	report.overviewDrag = stats(await dragFrames(h, 'n0', 60));
	// the app hands back a changed document: every entity and link a new object (a remote batch touching everything)
	report.changedDocument = stats(await changedDocument(h, 5));
	console.log(`network frame times (ms): ${JSON.stringify(report)}`);
	// precise V8 coverage (COVERAGE=1, every CI shard) slows every block many times over: the frames are still drawn and counted, but the
	// budget is only enforced in uninstrumented runs, where it measures the renderer rather than the instrumentation
	const timed = process.env.COVERAGE !== '1';
	for (const [k, v] of Object.entries(report)) {
		if (k === 'changedDocument') {
			// a whole new document (every item a new object) is reconciled and drawn within a second; 3 to 6 s before the list kept its rows
			if (timed) expect(v.max, 'changed document: reconcile and draw').toBeLessThan(1000);
			continue;
		}
		expect(v.n, `${k}: frames measured`).toBeGreaterThanOrEqual(50);
		if (timed) expect(v.p95, `${k}: 95th percentile frame time`).toBeLessThan(BUDGET_P95);
	}
});

/**
 * #447 P2 time axis: 5,000 events placed by time on a proportional axis (some spans), 7 bounded theme lines and 2,000 links (a tenth of them
 * theme-line ends with a time), with the ruler drawn every frame: pan and zoom stay within the same budget. The ruler's work is bounded by
 * the ticks in view, whatever the zoom.
 */
test('a timed chart (5,000 events, 2,000 links, the ruler) pans and zooms within the frame budget', async ({ h }) => {
	test.setTimeout(180_000);
	await h.stage.evaluate((el) => { (el as HTMLElement).style.height = '800px'; });
	await h.mount('NetworkPerf', { timed: true, n: 5000, m: 2000 }, { width: 1100 });
	await expect(h.stage.locator('canvas')).toHaveCount(1);
	const report: Record<string, ReturnType<typeof stats>> = {};
	report.detail = stats(await frames(h, (i) => ({ dx: i % 20 < 10 ? 40 : -40 }), 60));
	await h.page.evaluate(() => (window as any).__h.call('zoomTo', 0.55));
	report.middle = stats(await frames(h, (i) => ({ dx: i % 20 < 10 ? 60 : -60 }), 60));
	await h.page.evaluate(() => (window as any).__h.call('fit', undefined, { animate: false }));
	report.overview = stats(await frames(h, (i) => ({ dx: i % 20 < 10 ? 80 : -80 }), 60));
	report.zoom = stats(await frames(h, (i) => ({ zoom: true, dy: i < 30 ? -60 : 60 }), 60));
	console.log(`timed network frame times (ms): ${JSON.stringify(report)}`);
	const timed = process.env.COVERAGE !== '1';
	for (const [k, v] of Object.entries(report)) {
		expect(v.n, `${k}: frames measured`).toBeGreaterThanOrEqual(50);
		if (timed) expect(v.p95, `${k}: 95th percentile frame time`).toBeLessThan(BUDGET_P95);
	}
});

/**
 * The same timed chart on an ordered axis in a zone other than UTC (every distinct time a tick candidate, each label an Intl call in the
 * zone): the ruler's format and labels are cached, so pans and zooms stay within the budget.
 */
test('a timed chart on an ordered axis in New York pans and zooms within the frame budget', async ({ h }) => {
	test.setTimeout(180_000);
	await h.stage.evaluate((el) => { (el as HTMLElement).style.height = '800px'; });
	await h.mount('NetworkPerf', { timed: true, n: 5000, m: 2000, mode: 'ordered', timeZone: 'America/New_York' }, { width: 1100 });
	await expect(h.stage.locator('canvas')).toHaveCount(1);
	const report: Record<string, ReturnType<typeof stats>> = {};
	report.detail = stats(await frames(h, (i) => ({ dx: i % 20 < 10 ? 40 : -40 }), 60));
	await h.page.evaluate(() => (window as any).__h.call('zoomTo', 0.3));
	report.middle = stats(await frames(h, (i) => ({ dx: i % 20 < 10 ? 60 : -60 }), 60));
	report.zoom = stats(await frames(h, (i) => ({ zoom: true, dy: i < 30 ? -60 : 60 }), 60));
	console.log(`ordered New York network frame times (ms): ${JSON.stringify(report)}`);
	const timed = process.env.COVERAGE !== '1';
	for (const [k, v] of Object.entries(report)) {
		expect(v.n, `${k}: frames measured`).toBeGreaterThanOrEqual(50);
		if (timed) expect(v.p95, `${k}: 95th percentile frame time`).toBeLessThan(BUDGET_P95);
	}
});

/**
 * #447 P2: a force layout of the whole 5,000-entity, 10,000-link chart runs in the worker: the main thread keeps drawing within the frame
 * budget while it runs (panned a step every frame), the layout finishes in reasonable time, and a small selection is quick.
 */
test('a force layout of 5,000 entities and 10,000 links runs off the main thread; a small selection is quick', async ({ h }) => {
	test.setTimeout(240_000);
	await h.stage.evaluate((el) => { (el as HTMLElement).style.height = '800px'; });
	await h.mount('NetworkPerf', {}, { width: 1100 });
	await expect(h.stage.locator('canvas')).toHaveCount(1);
	await h.page.evaluate(() => (window as any).__h.call('zoomTo', 0.55));
	const r = await h.page.evaluate(async () => {
		const w = window as any;
		const canvas = document.querySelector('#stage canvas') as HTMLCanvasElement;
		const rect = canvas.getBoundingClientRect();
		const frames: number[] = [];
		const gaps: number[] = [];
		const obs = new PerformanceObserver((list) => { for (const e of list.getEntries()) if (e.name === 'truss-network:frame') frames.push(e.duration); });
		obs.observe({ entryTypes: ['measure'] });
		let done = false;
		const run = w.__h.call('layout', 'force', { animate: false }).then((x: unknown) => ((done = true), x));
		// pan a step every animation frame while the worker computes, and time the frames themselves
		let last = performance.now();
		let i = 0;
		while (!done) {
			await new Promise((res) => requestAnimationFrame(() => res(null)));
			const now = performance.now();
			gaps.push(now - last);
			last = now;
			canvas.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2, shiftKey: true, deltaY: i++ % 20 < 10 ? 40 : -40 }));
		}
		obs.disconnect();
		const whole = await run;
		// then a small selection (the worker is warm)
		const ids = Array.from({ length: 40 }, (_, k) => `n${k * 97}`);
		const small = await w.__h.call('layout', 'force', { ids, animate: false });
		return { whole, small, frames, gaps };
	});
	const s = stats(r.frames);
	// the frames drawn while the layout ran, before its result arrived (the last one or two draw the new document)
	const during = stats(r.frames.slice(0, -2));
	const gaps = stats(r.gaps.slice(1, -1));
	console.log(`layout force 5k/10k: ${r.whole.ms.toFixed(0)} ms, moved ${r.whole.moved}; frames while it ran ${JSON.stringify(during)} (all ${JSON.stringify(s)}), rAF gaps ${JSON.stringify(gaps)}; 40 ids: ${r.small.ms.toFixed(0)} ms, moved ${r.small.moved}`);
	expect(r.whole.moved).toBeGreaterThan(4000);
	expect(during.n, 'frames kept coming while the worker ran').toBeGreaterThan(20);
	const timed = process.env.COVERAGE !== '1';
	if (timed) {
		expect(during.p95, 'frame time while the layout runs').toBeLessThan(BUDGET_P95);
		// the main thread was never blocked for long: a frame at least every 100 ms, at the 95th percentile
		expect(gaps.p95, 'main-thread gaps while the layout runs').toBeLessThan(100);
		expect(r.whole.ms, '5,000 entities in the worker').toBeLessThan(30_000);
		expect(r.small.ms, '40 entities among 5,000').toBeLessThan(1000);
	}
});

/**
 * #447 P2 review: the strict timing checks for layouts (the functional specs in network-layout.spec.ts use generous bounds). A five-entity
 * find-path layout among the fixed chart stays well under 200 ms once the worker runs; themeline-order on 40 lines and 3,000 links stays
 * under 300 ms (its swap search is incremental and bounded).
 */
test('layout timing: a five-entity selection, and themeline-order on 40 lines with 3,000 links', async ({ h }) => {
	await h.stage.evaluate((el) => { (el as HTMLElement).style.height = '600px'; });
	await h.mount('NetworkApp', { sample: 'findPath' });
	const r = await h.page.evaluate(async () => {
		const w = window as any;
		const path = ['p0', 'p1', 'p2', 'p3', 'p4'];
		await w.__h.call('layout', 'force', { ids: path, animate: false });
		const small: number[] = [];
		for (const kind of ['force', 'circular', 'hierarchical', 'grouped', 'minimize-crossings']) small.push((await w.__h.call('layout', kind, { ids: path, animate: false, roots: ['p0'] })).ms);
		const { computeLayout } = w.__h.lib.networkLayout;
		let seed = 5;
		const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
		const lines = Array.from({ length: 40 }, (_, i) => ({ id: `L${i}`, x: 0, y: i * 50, l: 0, t: 0, r: 0, b: 0, move: 2, line: true }));
		const evs = Array.from({ length: 200 }, (_, i) => ({ id: `E${i}`, x: i * 30, y: rand() * 2000, l: -20, t: -15, r: 20, b: 15, move: 0 }));
		const edges = Array.from({ length: 3000 }, () => (rand() < 0.5 ? { a: Math.floor(rand() * 40), b: Math.floor(rand() * 40) } : { a: Math.floor(rand() * 40), b: 40 + Math.floor(rand() * 200) }));
		const req = { kind: 'themeline-order', nodes: [...lines, ...evs], edges };
		computeLayout(req);
		const t0 = performance.now();
		const res = computeLayout(req);
		return { small, lines: performance.now() - t0, inWorker: res.ms };
	});
	console.log(`layout timing: five entities ${r.small.map((x: number) => x.toFixed(0)).join(', ')} ms; themeline-order 40 lines / 3,000 links ${r.lines.toFixed(0)} ms`);
	if (process.env.COVERAGE !== '1') {
		for (const ms of r.small) expect(ms, 'a five-entity layout').toBeLessThan(200);
		expect(r.lines, 'themeline-order, 40 lines and 3,000 links').toBeLessThan(300);
	}
});
