import { test, expect, type Harness } from './fixtures';
import { combosOf } from '../src/harness/combos';
import { specs } from '../src/harness/specs';
import { wanted } from './helpers';

const D = { points: 30000, typed: true, groups: 0, axisLabels: false, title: false };
const canvas = (h: Harness) => h.stage.locator('canvas');
const readout = (h: Harness) => h.stage.locator('.sr');
const frame = (h: Harness) => h.stage.locator('.dc');

/** Distinct opaque-ish colours inside the plot area, to tell flat heatmap cells from a few markers. */
async function distinct(h: Harness, blue = false) {
	return canvas(h).evaluate((c: HTMLCanvasElement, blue: boolean) => {
		const dpr = window.devicePixelRatio || 1;
		const ctx = c.getContext('2d')!;
		const d = ctx.getImageData(Math.round(52 * dpr), Math.round(34 * dpr), c.width - Math.round(72 * dpr), c.height - Math.round(66 * dpr)).data;
		const seen = new Set<number>();
		let painted = 0;
		for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 30 && (!blue || (d[i + 2] > 150 && d[i] < 120))) { painted++; seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); }
		return { painted, colours: seen.size };
	}, blue);
}
async function box(h: Harness) {
	const b = (await frame(h).boundingBox())!;
	return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
}
const mode = (h: Harness, m: string) => expect(canvas(h)).toHaveAttribute('data-mode', m);

if (wanted('DensityChart')) {
	test.describe('DensityChart · rendering modes', () => {
		test('a large set is binned into a heatmap of flat cells', async ({ h }) => {
			await h.mount('DensityChart', D);
			await mode(h, 'heatmap');
			const { painted, colours } = await distinct(h);
			expect(painted).toBeGreaterThan(2000);
			expect(colours).toBeGreaterThan(4);
			await expect(readout(h)).toContainText('30,000 of 30,000 points in view, drawn as a density heatmap');
			await expect(frame(h)).toHaveAttribute('aria-label', /30,000 points/);
		});
		test('a small set is drawn as individual markers', async ({ h }) => {
			await h.mount('DensityChart', D, { props: { points: [{ x: 1, y: 1 }, { x: 5, y: 9 }, { x: 9, y: 4 }], xs: undefined, ys: undefined, groupIds: undefined, groupNames: undefined } });
			await mode(h, 'markers');
			const { painted } = await distinct(h, true);
			expect(painted).toBeGreaterThan(8);
			expect(painted).toBeLessThan(100);
			await expect(readout(h)).toContainText('3 of 3 points in view, drawn as individual markers');
		});
		test('markerThreshold moves the switch and cellSize changes the bins', async ({ h }) => {
			await h.mount('DensityChart', { ...D, points: 3000 });
			await mode(h, 'markers');
			await h.mount('DensityChart', { ...D, points: 3000 }, { props: { markerThreshold: 0.01 } });
			await mode(h, 'heatmap');
			await h.mount('DensityChart', { ...D, points: 3000 }, { props: { markerThreshold: 0.01, cellSize: 20 } });
			await mode(h, 'heatmap');
			await expect(h.stage.locator('.dc')).toBeVisible();
		});
		test('empty input renders an empty view', async ({ h }) => {
			await h.mount('DensityChart', D, { props: { points: [], xs: undefined, ys: undefined, groupIds: undefined, groupNames: undefined } });
			await mode(h, 'markers');
			await expect(readout(h)).toContainText('0 of 0 points in view');
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('tbody tr')).toHaveText('No points in view');
		});
		test('no input at all behaves as an empty set', async ({ h }) => {
			await h.mount('DensityChart', D, { props: { xs: undefined, ys: undefined, groupIds: undefined, groupNames: undefined } });
			await mode(h, 'markers');
			await expect(readout(h)).toContainText('0 of 0 points');
		});
		test('non-finite values are skipped; groups beyond eight fold into the first colour', async ({ h }) => {
			const pts = Array.from({ length: 10 }, (_, i) => ({ x: i, y: i * 2, group: `G${i}` }));
			await h.mount('DensityChart', D, { props: { points: [...pts, { x: NaN, y: 1 }, { x: 1, y: Infinity }, { x: 3, y: 3 }], xs: undefined, ys: undefined, groupIds: undefined, groupNames: undefined } });
			await mode(h, 'markers');
			await expect(readout(h)).toContainText('11 of 13 points');
			await expect(h.stage.locator('.legend button')).toHaveCount(8);
		});
		test('labels, title and typed groups', async ({ h }) => {
			await h.mount('DensityChart', { ...D, groups: 3, axisLabels: true, title: true });
			await mode(h, 'heatmap');
			await expect(h.stage.locator('.title')).toHaveText('Request density');
			await expect(readout(h)).toContainText('Latency (ms)');
			await expect(h.stage.locator('.legend button')).toHaveCount(3);
		});
		test('legend toggles hide a group from the view', async ({ h }) => {
			await h.mount('DensityChart', { ...D, points: 500, groups: 3 });
			await mode(h, 'markers');
			await expect(readout(h)).toContainText('500 of 500');
			await h.stage.getByRole('button', { name: 'Group 1' }).click();
			await expect(readout(h)).toContainText('333 of 500');
			await h.stage.getByRole('button', { name: 'Group 1' }).click();
			await expect(readout(h)).toContainText('500 of 500');
			await h.mount('DensityChart', { ...D, groups: 3 });
			await h.stage.getByRole('button', { name: 'Group 2' }).click();
			await expect(readout(h)).toContainText('20,000 of 30,000');
		});
		test('redraws when the OS colour scheme changes (no data-theme involved)', async ({ h }) => {
			await h.mount('DensityChart', D);
			await mode(h, 'heatmap');
			// a token value that only exists while the OS is in dark mode
			await h.page.evaluate(() => {
				const st = document.createElement('style');
				st.id = 'os-dark-ramp';
				// same selector as charts.css's own dark ramp (and later in the document, so it wins); every step red so any bin shows it
				st.textContent = `@media (prefers-color-scheme: dark) { :root:not([data-theme='light']) { ${Array.from({ length: 9 }, (_, i) => `--trc-seq-${i + 1}: #ff0000;`).join(' ')} } }`;
				document.head.append(st);
			});
			const hasRed = () =>
				canvas(h).evaluate((c: HTMLCanvasElement) => {
					const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
					for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 40 && d[i + 2] < 40 && d[i + 3] > 200) return true;
					return false;
				});
			try {
				await h.page.emulateMedia({ colorScheme: 'light' });
				await expect.poll(hasRed).toBe(false);
				await h.page.emulateMedia({ colorScheme: 'dark' });
				await expect.poll(hasRed).toBe(true);
			} finally {
				await h.page.emulateMedia({ colorScheme: null });
				await h.page.evaluate(() => document.getElementById('os-dark-ramp')?.remove());
			}
		});
		test('the ramp follows --trc-seq-* tokens and redraws on theme change', async ({ h }) => {
			await h.mount('DensityChart', D);
			await mode(h, 'heatmap');
			await h.page.evaluate(() => {
				document.documentElement.style.setProperty('--tr-font-sans', ' ');
				// the palette ships several steps; make every step red so the redraw is visible whatever the bin counts
				for (let i = 1; i <= 9; i++) document.documentElement.style.setProperty(`--trc-seq-${i}`, '#ff0000');
			});
			await h.theme('dark');
			await expect
				.poll(() =>
					canvas(h).evaluate((c: HTMLCanvasElement) => {
						const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
						for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 40 && d[i + 2] < 40 && d[i + 3] > 200) return true;
						return false;
					})
				)
				.toBe(true);
			await h.page.evaluate(() => {
				document.documentElement.style.removeProperty('--tr-font-sans');
				for (let i = 1; i <= 9; i++) document.documentElement.style.removeProperty(`--trc-seq-${i}`);
			});
			await h.theme('light');
		});
	});

	test.describe('DensityChart · pan and zoom', () => {
		test('wheel zooms toward the cursor until markers appear; reset restores the heatmap', async ({ h }) => {
			await h.mount('DensityChart', D);
			await mode(h, 'heatmap');
			const reset = h.stage.getByRole('button', { name: 'Reset view' });
			await expect(reset).toBeDisabled();
			const b = await box(h);
			await h.page.mouse.move(b.cx, b.cy);
			for (let i = 0; i < 8; i++) await h.page.mouse.wheel(0, -400);
			await mode(h, 'markers');
			await expect(reset).toBeEnabled();
			await h.page.mouse.wheel(0, 100000);
			await mode(h, 'heatmap');
			await expect(reset).toBeDisabled();
			await h.page.mouse.wheel(0, -2000);
			await reset.click();
			await expect(readout(h)).toContainText('30,000 of 30,000');
		});
		test('double click zooms in; drag pans', async ({ h }) => {
			await h.mount('DensityChart', D);
			await mode(h, 'heatmap');
			const b = await box(h);
			await h.page.mouse.dblclick(b.cx, b.cy);
			await expect(h.stage.getByRole('button', { name: 'Reset view' })).toBeEnabled();
			const before = await readout(h).textContent();
			await h.page.mouse.move(b.cx, b.cy);
			await h.page.mouse.down();
			await h.page.mouse.move(b.cx + 120, b.cy + 40, { steps: 4 });
			await h.page.mouse.up();
			await expect(readout(h)).not.toHaveText(before!);
			await h.page.mouse.move(b.cx, b.cy + 5);
		});
		test('pinch with two pointers zooms around their midpoint', async ({ h }) => {
			await h.mount('DensityChart', D);
			await mode(h, 'heatmap');
			await frame(h).evaluate((el) => {
				const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
				const fire = (type: string, id: number, x: number) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: cy, bubbles: true, isPrimary: id === 21 }));
				fire('pointerdown', 21, cx - 20);
				fire('pointerdown', 22, cx + 20);
				for (let s = 1; s <= 8; s++) { fire('pointermove', 21, cx - 20 - s * 15); fire('pointermove', 22, cx + 20 + s * 15); }
				fire('pointerup', 21, 0);
				fire('pointercancel', 22, 0);
				// two pointers that start on the same spot (zero spread) must not blow up the view
				fire('pointerdown', 23, cx);
				fire('pointerdown', 24, cx);
				fire('pointermove', 23, cx + 30);
				fire('pointerup', 23, 0);
				fire('pointerup', 24, 0);
			});
			await expect(h.stage.getByRole('button', { name: 'Reset view' })).toBeEnabled();
		});
		test('keyboard: plus, minus, zero and arrows', async ({ h }) => {
			await h.mount('DensityChart', D);
			await mode(h, 'heatmap');
			const f = frame(h);
			await f.focus();
			const home = await readout(h).textContent();
			await f.press('+');
			await f.press('=');
			await expect(readout(h)).not.toHaveText(home!);
			const zoomed = await readout(h).textContent();
			for (const k of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown']) await f.press(k);
			await f.press('ArrowRight');
			await expect(readout(h)).not.toHaveText(zoomed!);
			await f.press('-');
			await f.press('_');
			await expect(readout(h)).toHaveText(home!);
			await f.press('+');
			await f.press('0');
			await expect(readout(h)).toHaveText(home!);
			await f.press('Tab');
		});
	});

	test.describe('DensityChart · tooltip, readout and table', () => {
		test('hovering a heatmap cell reports its count; empty space shows nothing', async ({ h }) => {
			await h.mount('DensityChart', { ...D, axisLabels: true });
			await mode(h, 'heatmap');
			const b = await box(h);
			await h.page.mouse.move(b.cx, b.cy);
			await expect(h.stage.locator('.tip')).toContainText('points');
			await expect(h.stage.locator('.tip')).toContainText('Latency (ms)');
			await expect(h.stage.locator('.ring')).toBeVisible();
			await frame(h).focus();
			await h.page.keyboard.press('Escape');
			await expect(h.stage.locator('.tip')).toHaveCount(0);
			await h.page.mouse.move(b.x + 56, b.y + 38);
			await expect(h.stage.locator('.tip')).toHaveCount(0);
			await h.page.mouse.move(b.x + 5, b.y + 5);
			await expect(h.stage.locator('.tip')).toHaveCount(0);
			await h.page.mouse.move(b.cx, b.cy);
			await expect(h.stage.locator('.tip')).toBeVisible();
			await h.page.mouse.move(b.x + b.w + 50, b.y + b.h + 50);
			await expect(h.stage.locator('.tip')).toHaveCount(0);
		});
		test('hovering a marker reports the nearest point and its group', async ({ h }) => {
			const pts = [{ x: 0, y: 0, group: 'North' }, { x: 99.2, y: 99.6, group: 'South' }, { x: 100, y: 100, group: 'South' }, { x: 50, y: 50 }, { x: 100, y: 0, group: 'North' }];
			await h.mount('DensityChart', { ...D, axisLabels: true }, { props: { points: pts, xs: undefined, ys: undefined, groupIds: undefined, groupNames: undefined } });
			await mode(h, 'markers');
			const b = await box(h);
			// the top-right corner of the plot area, where (100, 100) sits
			const corner = [b.x + b.w - 16 - 3, b.y + 32 + 3] as const;
			await h.page.mouse.move(...corner);
			await expect(h.stage.locator('.tip')).toContainText('South');
			await expect(h.stage.locator('.tip')).toContainText('99.2');
			await expect(h.stage.locator('.tip')).toContainText('Latency (ms)');
			await h.page.mouse.move(b.x + 48 + (b.w - 64) / 2, b.y + 32 + (b.h - 60) / 2);
			await expect(h.stage.locator('.tip .head')).toHaveText('North');
			await h.page.mouse.move(b.x + 100, b.y + 60);
			await expect(h.stage.locator('.tip')).toHaveCount(0);
			await h.stage.getByRole('button', { name: 'South' }).click();
			await h.page.mouse.move(...corner);
			await expect(h.stage.locator('.tip')).toHaveCount(0);
		});
		test('ungrouped markers are titled Point', async ({ h }) => {
			await h.mount('DensityChart', D, { props: { points: [{ x: 0, y: 0 }, { x: 10, y: 10 }], xs: undefined, ys: undefined, groupIds: undefined, groupNames: undefined } });
			await mode(h, 'markers');
			const b = await box(h);
			await h.page.mouse.move(b.x + b.w - 16 - 3, b.y + 32 + 3);
			await expect(h.stage.locator('.tip .head')).toHaveText('Point');
			await expect(h.stage.locator('.tip')).toContainText('x');
		});
		test('empty heatmap cells have no tooltip', async ({ h }) => {
			const pts = Array.from({ length: 6000 }, (_, i) => (i % 2 ? { x: 100, y: 100 } : { x: 0, y: 0 }));
			await h.mount('DensityChart', D, { props: { points: pts, xs: undefined, ys: undefined, groupIds: undefined, groupNames: undefined, markerThreshold: 0.001 } });
			await mode(h, 'heatmap');
			const b = await box(h);
			await h.page.mouse.move(b.x + 48 + 3, b.y + 32 + 260);
			await expect(h.stage.locator('.tip')).toContainText('3,000');
			await h.page.mouse.move(b.x + 48 + (b.w - 64) / 2, b.y + 32 + 130);
			await expect(h.stage.locator('.tip')).toHaveCount(0);
		});
		test('the table summarises the current view as binned counts, not raw rows', async ({ h }) => {
			await h.mount('DensityChart', D);
			await mode(h, 'heatmap');
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('caption')).toContainText('30,000 points in view');
			await expect(h.stage.locator('caption')).toContainText('busiest 12 shown');
			expect(await h.stage.locator('tbody tr').count()).toBeLessThanOrEqual(12);
			await expect(h.stage.locator('tbody tr').first().locator('td').nth(3)).toContainText('%');
			await h.stage.getByRole('button', { name: 'Chart' }).click();
			await mode(h, 'heatmap');
			// zooming into the corner changes what the table summarises
			await frame(h).focus();
			for (let i = 0; i < 4; i++) await frame(h).press('+');
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('caption')).not.toContainText('30,000 points in view');
			await h.stage.getByRole('button', { name: 'Chart' }).click();
		});
		test('a small set lists every region without truncation', async ({ h }) => {
			await h.mount('DensityChart', D, { props: { points: [{ x: 1, y: 1 }, { x: 9, y: 9 }], xs: undefined, ys: undefined, groupIds: undefined, groupNames: undefined } });
			await h.stage.getByRole('button', { name: 'Table' }).click();
			await expect(h.stage.locator('tbody tr')).toHaveCount(2);
			await expect(h.stage.locator('caption')).not.toContainText('busiest');
		});
	});

	test.describe('DensityChart · structure and performance', () => {
		test('role, label and no stray errors', async ({ h }) => {
			await h.mount('DensityChart', D);
			await mode(h, 'heatmap');
			await expect(h.stage.getByRole('group', { name: /Density chart, 30,000 points/ })).toBeVisible();
			expect(await h.audit()).toEqual([]);
			expect(h.errors).toEqual([]);
		});
		test('one million points: mount, bin and first draw stay inside the time budget', async ({ h }) => {
			// precise V8 coverage counts every block execution, which slows a tight 10^6-iteration loop many times over:
			// under COVERAGE=1 (every CI shard) this still checks that 10^6 points render and respond, but the timings
			// would measure the instrumentation, so the budgets are only enforced in uninstrumented runs
			const timed = process.env.COVERAGE !== '1';
			const t0 = Date.now();
			await h.mount('DensityChart', { ...D, points: 1_000_000, groups: 3 });
			await mode(h, 'heatmap');
			const first = Date.now() - t0;
			console.log(`1e6 points: mount + first draw ${first} ms`);
			if (timed) expect(first).toBeLessThan(6000);
			await expect(readout(h)).toContainText('1,000,000 of 1,000,000');
			// interaction redraws (one binning pass over 10^6 values) are fast too
			const b = await box(h);
			await h.page.mouse.move(b.cx, b.cy);
			const t1 = Date.now();
			for (let i = 0; i < 5; i++) await h.page.mouse.wheel(0, -300);
			await expect(readout(h)).not.toContainText('1,000,000 of');
			console.log(`1e6 points: five wheel zooms ${Date.now() - t1} ms`);
			if (timed) expect(Date.now() - t1).toBeLessThan(4000);
			expect(h.errors).toEqual([]);
		});
	});
}

// the matrix covers the combination space; this keeps the spec in sync with the harness
test('DensityChart harness spec is enumerable', () => {
	expect(combosOf(specs.DensityChart).length).toBeGreaterThan(10);
});
