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
	console.log(`network frame times (ms): ${JSON.stringify(report)}`);
	// precise V8 coverage (COVERAGE=1, every CI shard) slows every block many times over: the frames are still drawn and counted, but the
	// budget is only enforced in uninstrumented runs, where it measures the renderer rather than the instrumentation
	const timed = process.env.COVERAGE !== '1';
	for (const [k, v] of Object.entries(report)) {
		expect(v.n, `${k}: frames measured`).toBeGreaterThanOrEqual(50);
		if (timed) expect(v.p95, `${k}: 95th percentile frame time`).toBeLessThan(BUDGET_P95);
	}
});
