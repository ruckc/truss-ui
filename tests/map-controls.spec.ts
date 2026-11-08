import { test, expect, type Harness } from './fixtures';

/** Standalone controls (ZoomControl, Compass, ScaleBar, Attribution) on an app-owned, vector-only OpenLayers map: no network. */
const ready = async (h: Harness) => {
	await h.page.waitForFunction(() => !!(window as any).__olmap);
	await h.settle(150);
};
const mountControls = async (h: Harness, combo: Record<string, unknown>, props?: Record<string, unknown>) => {
	await h.mount('MapControls', combo, { props });
	await ready(h);
};
const zoomOf = (h: Harness) => h.page.evaluate(() => (window as any).__olmap.getView().getZoom());
const rotationOf = (h: Harness) => h.page.evaluate(() => (window as any).__olmap.getView().getRotation());
const view = (h: Harness, js: string) => h.page.evaluate((src) => new Function('m', src)((window as any).__olmap), js);
const btn = (h: Harness, name: string | RegExp) => h.stage.getByRole('button', { name });

test.describe('scale maths', () => {
	test('niceLength only returns 1, 2, 5 times a power of ten, or a quarter or a half', async ({ h }) => {
		const cases: [number, number][] = [[1, 1], [1.9, 1], [3, 2], [7, 5], [49, 20], [130, 100], [250, 200], [4999, 2000], [60000, 50000], [0.6, 0.5], [0.3, 0.25], [0.1, 0.25]];
		for (const [max, want] of cases) expect(await h.lib('mapUtil.niceLength', max), `max ${max}`).toBe(want);
		// sweep: every result is allowed and never exceeds the maximum
		const bad = await h.page.evaluate(() => {
			const { niceLength } = (window as any).__h.lib.mapUtil;
			const ok = /^(0\.25|0\.5|[125]0*)$/;
			const out: number[] = [];
			for (let x = 0.3; x < 1e7; x *= 1.07) { const n = niceLength(x); if (!ok.test(String(n)) || n > x) out.push(x); }
			return out;
		});
		expect(bad).toEqual([]);
	});

	test('formatNice writes quarters and halves as fractions', async ({ h }) => {
		expect(await h.lib('mapUtil.formatNice', 0.25)).toBe('¼');
		expect(await h.lib('mapUtil.formatNice', 0.5)).toBe('½');
		expect(await h.lib('mapUtil.formatNice', 1000)).toBe('1000');
	});

	test('scaleSegment picks the unit and a length that fits', async ({ h }) => {
		const seg = (mpp: number, px: number, sys: string) => h.lib('mapUtil.scaleSegment', mpp, px, sys);
		expect(await seg(1, 120, 'metric')).toMatchObject({ unit: 'm', value: 100, label: '100 m' });
		expect(await seg(1, 120, 'imperial')).toMatchObject({ unit: 'ft', value: 200, label: '200 ft' });
		expect(await seg(3, 120, 'metric')).toMatchObject({ unit: 'km', value: 0.25, label: '¼ km' });
		expect(await seg(3, 120, 'imperial')).toMatchObject({ unit: 'ft', value: 1000 });
		expect(await seg(40, 120, 'metric')).toMatchObject({ unit: 'km', value: 2 });
		expect(await seg(40, 120, 'imperial')).toMatchObject({ unit: 'mi', value: 2 });
		expect(await seg(100, 120, 'imperial')).toMatchObject({ unit: 'mi', value: 5 });
		expect(await seg(0.003, 120, 'metric')).toMatchObject({ unit: 'm', value: 0.25 });
		expect(await seg(0.00001, 120, 'metric')).toMatchObject({ unit: 'cm', value: 0.25 });
		const s = await seg(2, 100, 'metric');
		expect(s.width).toBeLessThanOrEqual(100);
		expect(s.width).toBeGreaterThan(40);
	});
});

test.describe('segmented scale maths', () => {
	const seg = (unit: string, value: number, width: number) => ({ unit, value, label: '', width });
	test('tick labels use fractions, whole numbers and the unit on the last tick; 4 segments if they fit, else 2', async ({ h }) => {
		const t = (u: string, v: number, w: number) => h.lib('mapUtil.scaleTicks', seg(u, v, w));
		const wide = await t('mi', 1, 120);
		expect(wide.count).toBe(4);
		expect(wide.ticks.map((k: any) => k.label)).toEqual(['0', '¼', '½', '¾', '1 mi']);
		expect(wide.ticks.map((k: any) => k.pos)).toEqual([0, 0.25, 0.5, 0.75, 1]);
		const two = await t('km', 2, 120);
		expect(two.ticks.map((k: any) => k.label)).toEqual(['0', '½', '1', '1.5', '2 km']);
		const narrow = await t('km', 2, 40);
		expect(narrow.count).toBe(2);
		expect(narrow.ticks.map((k: any) => k.label)).toEqual(['0', '1', '2 km']);
	});
	test('ticksFit, rect helpers', async ({ h }) => {
		expect(await h.lib('mapUtil.ticksFit', ['0', '1', '2 km'], 100)).toBe(true);
		expect(await h.lib('mapUtil.ticksFit', ['0', '1', '2 km'], 10)).toBe(false);
		const area = { left: 0, top: 0, right: 400, bottom: 300 };
		const box = { left: 8, top: 8, right: 40, bottom: 80 };
		expect(await h.lib('mapUtil.cornerZone', area, box, 'top-left')).toEqual({ left: 0, top: 0, right: 40, bottom: 80 });
		expect(await h.lib('mapUtil.cornerZone', area, box, 'top-right')).toEqual({ left: 8, top: 0, right: 400, bottom: 80 });
		expect(await h.lib('mapUtil.cornerZone', area, box, 'bottom-left')).toEqual({ left: 0, top: 8, right: 40, bottom: 300 });
		expect(await h.lib('mapUtil.cornerZone', area, box, 'bottom-right')).toEqual({ left: 8, top: 8, right: 400, bottom: 300 });
		expect(await h.lib('mapUtil.cornerZone', area, box, 'none')).toEqual(box);
		expect(await h.lib('mapUtil.rectDistance', box, 20, 20)).toBe(0);
		expect(await h.lib('mapUtil.rectDistance', box, 43, 84)).toBe(5);
	});
	test('ratio: 0.28 mm pixel, two significant figures; descriptions in words', async ({ h }) => {
		expect(await h.lib('mapUtil.scaleRatio', 6.72)).toBe(24000);
		expect(await h.lib('mapUtil.scaleRatio', 6.6867)).toBe(24000);
		expect(await h.lib('mapUtil.scaleRatio', 0.00001)).toBe(1);
		expect(await h.lib('mapUtil.formatRatio', 24000)).toBe('1 : 24,000');
		expect(await h.lib('mapUtil.describeRatio', 24000)).toBe('1 to 24,000');
		expect(await h.lib('mapUtil.describeSegment', seg('mi', 1, 1))).toBe('1 mile');
		expect(await h.lib('mapUtil.describeSegment', seg('ft', 2, 1))).toBe('2 feet');
		expect(await h.lib('mapUtil.roundSig', 23873, 2)).toBe(24000);
	});
});

test.describe('ScaleBar segmented', () => {
	test('draws alternating segments with labels, a ratio line and a text description', async ({ h }) => {
		await mountControls(h, { which: 'scale', reveal: 'always', extra: false, segmented: true });
		const sb = h.stage.getByRole('img', { name: /^Scale: / });
		await expect(sb).toBeVisible();
		await expect(h.stage.locator('.sb .seg')).toHaveCount(2);
		await expect(h.stage.locator('.sb .ratio')).toHaveText(/^1 : [\d,]+$/);
		const first = h.stage.locator('.sb .seg').first();
		const n = await first.locator('.track span').count();
		expect([2, 4]).toContain(n);
		await expect(first.locator('.ticks span')).toHaveCount(n + 1);
		const dark = await first.locator('.track span').evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundColor));
		expect(dark[0]).not.toBe(dark[1]);
		expect(dark[0]).toBe(dark[2 % dark.length]);
		const label = (await sb.getAttribute('aria-label'))!;
		expect(label).toMatch(/^Scale: .+ (kilometres?|metres?)?.*; 1 to [\d,]+$/);
		const ticks = await first.locator('.ticks span').allTextContents();
		expect(ticks[0]).toBe('0');
		expect(ticks[ticks.length - 1]).toMatch(/ (km|m)$/);
		// adjacent labels do not collide
		const boxes = await first.locator('.ticks span').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }));
		for (let i = 1; i < boxes.length; i++) expect(boxes[i][0]).toBeGreaterThanOrEqual(boxes[i - 1][1]);
	});

	test('the segmented bar follows the view and the ratio changes with zoom', async ({ h }) => {
		await mountControls(h, { which: 'scale', reveal: 'always', extra: true, segmented: true });
		await expect(h.stage.locator('.sb .seg')).toHaveCount(1);
		await view(h, 'm.getView().setZoom(5)');
		const a = await h.stage.locator('.sb .ratio').textContent();
		await view(h, 'm.getView().setZoom(7)');
		await expect.poll(() => h.stage.locator('.sb .ratio').textContent()).not.toBe(a);
	});
});

test.describe('ScaleBar', () => {
	const ALLOWED = /^(¼|½|[125]0*) (km|m|cm|mi|ft|in)$/;
	const labels = async (h: Harness) => h.stage.locator('.sb .bar').allTextContents();

	test('shows metric and imperial bars and updates as the view zooms', async ({ h }) => {
		await mountControls(h, { which: 'scale', reveal: 'always', extra: false });
		const sb = h.stage.getByRole('img', { name: /^Scale: / });
		await expect(sb).toBeVisible();
		await expect(h.stage.locator('.sb .bar')).toHaveCount(2);
		const seen = new Set<string>();
		for (let z = 1; z <= 8; z += 0.5) {
			await view(h, `m.getView().setZoom(${z})`);
			await expect.poll(async () => (await labels(h)).join()).not.toBe('');
			const now = await labels(h);
			for (const l of now) expect(l, `zoom ${z}`).toMatch(ALLOWED);
			seen.add(now.join('|'));
			expect(await sb.getAttribute('aria-label')).toMatch(/^Scale: [^;]+ (kilometres?|metres?|centimetres?), [^;]+ (miles?|feet|foot|inch|inches)$/);
		}
		expect(seen.size).toBeGreaterThan(5);
		// metric first, imperial second
		const [metric, imperial] = await labels(h);
		expect(metric).toMatch(/ (km|m)$/);
		expect(imperial).toMatch(/ (mi|ft)$/);
	});

	test('the bar width follows the length it names', async ({ h }) => {
		await mountControls(h, { which: 'scale', reveal: 'always', extra: false });
		const widths = await h.stage.locator('.sb .bar').evaluateAll((els) => els.map((e) => (e as HTMLElement).getBoundingClientRect().width));
		for (const w of widths) { expect(w).toBeGreaterThan(8); expect(w).toBeLessThanOrEqual(121); }
	});

	test('units can be limited to one system', async ({ h }) => {
		await mountControls(h, { which: 'scale', reveal: 'always', extra: true });
		await expect(h.stage.locator('.sb .bar')).toHaveCount(1);
		expect((await labels(h))[0]).toMatch(/ (km|m)$/);
	});

	test('follows a replaced view, hides without a usable view and without a map', async ({ h }) => {
		await mountControls(h, { which: 'scale', reveal: 'always', extra: false });
		await expect(h.stage.locator('.sb')).toBeVisible();
		await view(h, 'm.setView(new (m.getView().constructor)({}))'); // no centre or resolution yet
		await expect(h.stage.locator('.sb')).toHaveCount(0);
		await view(h, 'm.setView(new (m.getView().constructor)({ center: [0, 0], zoom: 6 }))');
		await expect(h.stage.locator('.sb')).toBeVisible();
		await h.set('hide', true);
		await expect(h.stage.locator('.sb')).toHaveCount(0);
	});
});

test.describe('ZoomControl', () => {
	test('the buttons change the view zoom', async ({ h }) => {
		await mountControls(h, { which: 'zoom', reveal: 'always', extra: false });
		expect(await zoomOf(h)).toBe(3);
		await btn(h, 'Zoom in').click();
		await expect.poll(() => zoomOf(h)).toBeCloseTo(4, 3);
		await btn(h, 'Zoom out').click({ clickCount: 2, delay: 20 }); // quick clicks add up
		await expect.poll(() => zoomOf(h)).toBeCloseTo(2, 3);

		await expect(h.stage.getByRole('toolbar', { name: 'Map zoom' })).toBeVisible();
		await expect(btn(h, 'Fit to extent')).toHaveCount(0);
	});

	test('a click during an animation that is not ours steps from where the view is', async ({ h }) => {
		await mountControls(h, { which: 'zoom', reveal: 'always', extra: false });
		await view(h, 'm.getView().animate({ zoom: 6, duration: 400 })');
		await btn(h, 'Zoom in').click();
		await expect.poll(() => zoomOf(h)).toBeGreaterThan(3.9);
	});

	test('a button is disabled at the zoom limits', async ({ h }) => {
		await mountControls(h, { which: 'zoom', reveal: 'always', extra: false });
		await view(h, 'm.getView().setZoom(8)');
		await expect(btn(h, 'Zoom in')).toBeDisabled();
		await expect(btn(h, 'Zoom out')).toBeEnabled();
		await view(h, 'm.getView().setZoom(1)');
		await expect(btn(h, 'Zoom out')).toBeDisabled();
		await expect(btn(h, 'Zoom in')).toBeEnabled();
	});

	test('the fit button fits the projection extent, or the extent you pass', async ({ h }) => {
		await mountControls(h, { which: 'zoom', reveal: 'always', extra: true });
		await view(h, 'm.getView().setZoom(6)');
		await btn(h, 'Fit to extent').click();
		await expect.poll(() => zoomOf(h)).toBeLessThan(3);
		await h.page.evaluate(() => (window as any).__h.clear());
		await h.mount('MapControls', { which: 'zoom', reveal: 'always', extra: true }, { props: { extent: [-1000, -1000, 1000, 1000] } });
		await ready(h);
		await btn(h, 'Fit to extent').click();
		await expect.poll(() => zoomOf(h)).toBeGreaterThan(7.5); // a 2 km box fills the view up to the zoom limit
	});

	test('controls disable when there is no map', async ({ h }) => {
		await mountControls(h, { which: 'zoom', reveal: 'always', extra: true });
		await h.set('hide', true);
		await expect(btn(h, 'Zoom in')).toBeDisabled();
		await expect(btn(h, 'Zoom out')).toBeDisabled();
		await expect(btn(h, 'Fit to extent')).toBeDisabled();
	});

	test('follows a replaced view', async ({ h }) => {
		await mountControls(h, { which: 'zoom', reveal: 'always', extra: false });
		const before = await view(h, 'return m.getView().getListeners("change:resolution")?.length');
		expect(before).toBeGreaterThan(0);
		await view(h, 'window.__old = m.getView(); m.setView(new (m.getView().constructor)({ center: [0, 0], zoom: 8, maxZoom: 8 }))');
		await expect(btn(h, 'Zoom in')).toBeDisabled();
		expect(await h.page.evaluate(() => (window as any).__old.getListeners('change:resolution')?.length ?? 0)).toBe(0);
	});
});

test.describe('ZoomControl proximity reveal', () => {
	const tb = (h: Harness) => h.stage.getByRole('toolbar', { name: 'Map zoom' });
	const box = async (h: Harness) => (await tb(h).boundingBox())!;

	test('appears when the pointer is near, hides when it moves away or leaves', async ({ h }) => {
		await mountControls(h, { which: 'zoom', reveal: 'proximity', extra: false });
		await expect(tb(h)).toHaveCSS('opacity', '0');
		const b = await box(h);
		await h.page.mouse.move(b.x + b.width + 400, b.y + b.height + 200);
		await expect(tb(h)).toHaveCSS('opacity', '0');
		await h.page.mouse.move(b.x + b.width + 40, b.y + 10);
		await expect(tb(h)).toHaveCSS('opacity', '1');
		await h.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
		await expect(tb(h)).toHaveCSS('opacity', '1');
		await h.page.mouse.move(b.x + b.width + 400, b.y + b.height + 200);
		await expect(tb(h)).toHaveCSS('opacity', '0');
		await h.page.mouse.move(b.x + b.width + 40, b.y + 10);
		await expect(tb(h)).toHaveCSS('opacity', '1');
		await h.page.evaluate(() => document.documentElement.dispatchEvent(new Event('pointerleave')));
		await expect(tb(h)).toHaveCSS('opacity', '0');
	});

	test('measures from the map corner region: diagonal approach reveals at about the distance, the far edge does not', async ({ h }) => {
		await mountControls(h, { which: 'zoom', reveal: 'proximity', extra: false }, { distance: 100 });
		const b = await box(h);
		const host = (await h.stage.locator('.host').boundingBox())!;
		const rx = b.x + b.width;
		const ry = b.y + b.height;
		// diagonally from the map centre, just outside then just inside 100px of the control's nearest corner
		const d = (r: number) => r / Math.SQRT2;
		await h.page.mouse.move(rx + d(112), ry + d(112));
		await expect(tb(h)).toHaveCSS('opacity', '0');
		await h.page.mouse.move(rx + d(88), ry + d(88));
		await expect(tb(h)).toHaveCSS('opacity', '1');
		// the corner region reaches the map edge: beside the control, over the corner's own edge
		await h.page.mouse.move(host.x + 1, ry + 90);
		await expect(tb(h)).toHaveCSS('opacity', '1');
		await h.page.mouse.move(rx + 90, host.y + 1);
		await expect(tb(h)).toHaveCSS('opacity', '1');
		// the far edge of the map
		await h.page.mouse.move(host.x + host.width - 4, host.y + host.height - 4);
		await expect(tb(h)).toHaveCSS('opacity', '0');
		await h.page.mouse.move(host.x + 4, host.y + host.height - 4);
		await expect(tb(h)).toHaveCSS('opacity', '0');
	});

	test('the default distance is forgiving (160) and position=none measures from the control box', async ({ h }) => {
		await mountControls(h, { which: 'zoom', reveal: 'proximity', extra: false });
		let b = await box(h);
		await h.page.mouse.move(b.x + b.width + 150, b.y + b.height + 1);
		await expect(tb(h)).toHaveCSS('opacity', '1');
		await h.page.mouse.move(b.x + b.width + 175, b.y + b.height + 1);
		await expect(tb(h)).toHaveCSS('opacity', '0');
		await mountControls(h, { which: 'zoom', reveal: 'proximity', extra: false }, { position: 'none', distance: 50 });
		b = await box(h);
		await h.page.mouse.move(b.x + b.width + 40, b.y + b.height + 1);
		await expect(tb(h)).toHaveCSS('opacity', '1');
		await h.page.mouse.move(b.x + b.width + 70, b.y + b.height + 1);
		await expect(tb(h)).toHaveCSS('opacity', '0');
	});

	test('anchored bottom-right, the zone grows from that corner', async ({ h }) => {
		await mountControls(h, { which: 'zoom', reveal: 'proximity', extra: false }, { position: 'bottom-right', distance: 60 });
		const b = await box(h);
		const host = (await h.stage.locator('.host').boundingBox())!;
		await h.page.mouse.move(host.x + 2, host.y + 2);
		await expect(tb(h)).toHaveCSS('opacity', '0');
		await h.page.mouse.move(b.x - 40, host.y + host.height - 1);
		await expect(tb(h)).toHaveCSS('opacity', '1');
	});

	test('touch pointers do not reveal it, keyboard focus does', async ({ h }) => {
		await mountControls(h, { which: 'zoom', reveal: 'proximity', extra: false });
		const b = await box(h);
		await h.page.evaluate(([x, y]) => document.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'touch', clientX: x, clientY: y })), [b.x + 5, b.y + 5]);
		await expect(tb(h)).toHaveCSS('opacity', '0');
		await btn(h, 'Zoom in').focus();
		await expect(tb(h)).toHaveCSS('opacity', '1');
		await btn(h, 'Zoom in').blur();
		await expect(tb(h)).toHaveCSS('opacity', '0');
	});

	test('on a coarse (touch) primary pointer it is not shown at all, and follows changes', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			const orig = w.matchMedia;
			w.__mm = orig;
			w.__mq = { matches: true, calls: 0, fn: undefined as undefined | (() => void) };
			w.matchMedia = (q: string) => (q.includes('coarse')
				? { get matches() { return w.__mq.matches; }, media: q, addEventListener: (_: string, f: () => void) => { w.__mq.fn = f; }, removeEventListener: () => { w.__mq.fn = undefined; } }
				: orig.call(window, q));
		});
		try {
			await mountControls(h, { which: 'zoom', reveal: 'proximity', extra: false });
			await expect(tb(h)).toBeHidden();
			await h.page.evaluate(() => { const q = (window as any).__mq; q.matches = false; q.fn(); });
			await expect(tb(h)).toBeVisible();
			await expect(tb(h)).toHaveCSS('opacity', '0');
			await h.page.evaluate(() => (window as any).__h.clear());
			expect(await h.page.evaluate(() => (window as any).__mq.fn)).toBeUndefined();
		} finally {
			await h.page.evaluate(() => { (window as any).matchMedia = (window as any).__mm; });
		}
	});
});

test.describe('Compass', () => {
	// The worker's page is shared, and the permission tests swap the orientation API on `window`: start every test
	// from the browser's own API (desktop Chromium has no requestPermission), whatever ran before it in this worker.
	test.beforeEach(async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			if (w.__doeSaved) { w.DeviceOrientationEvent = w.__doeSaved; w.__doeSaved = undefined; }
			if (w.DeviceOrientationEvent) delete w.DeviceOrientationEvent.requestPermission;
			w.__stubbed = false;
			w.__doeReq = undefined;
		});
	});

	const compass = (h: Harness) => h.stage.locator('.cp');
	const needle = (h: Harness) => h.stage.locator('.cp svg').first();

	test('rotates with the view and shows the bearing', async ({ h }) => {
		await mountControls(h, { which: 'compass', reveal: 'always', extra: false });
		await expect(compass(h)).toHaveAttribute('data-bearing', '0');
		await view(h, 'm.getView().setRotation(0.5)');
		await expect(needle(h)).toHaveCSS('transform', /matrix/);
		await expect(needle(h)).toHaveAttribute('style', /rotate\(0\.5rad\)/);
		await expect(compass(h)).toHaveAttribute('data-bearing', '331');
		await expect(btn(h, /Compass: bearing 331 degrees/)).toBeVisible();
		await view(h, 'm.getView().setRotation(-Math.PI / 2)');
		await expect(compass(h)).toHaveAttribute('data-bearing', '90');
	});

	test('clicking resets to north-up, by the shorter way round', async ({ h }) => {
		await mountControls(h, { which: 'compass', reveal: 'always', extra: false });
		await view(h, 'm.getView().setRotation(1.2)');
		await btn(h, /Reset to north/).click();
		await expect.poll(() => rotationOf(h)).toBeCloseTo(0, 3);
		// just short of a full turn: it carries on to the full turn instead of unwinding back through half a turn
		const low = await h.page.evaluate(async () => {
			const v = (window as any).__olmap.getView();
			v.setRotation(6);
			const seen: number[] = [];
			const on = () => { seen.push(v.getRotation()); };
			v.on('change:rotation', on);
			(document.querySelector('.cp .b') as HTMLButtonElement).click();
			await new Promise((r) => setTimeout(r, 600));
			v.un('change:rotation', on);
			return seen.slice(0, -1); // the last reading is the view settling on north
		});
		expect(low.length).toBeGreaterThan(2);
		expect(Math.min(...low)).toBeGreaterThan(5.9);
		expect(((await rotationOf(h)) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)).toBeCloseTo(0, 3);
	});

	test('follows a replaced view and disables without a map', async ({ h }) => {
		await mountControls(h, { which: 'compass', reveal: 'always', extra: true });
		await view(h, 'm.setView(new (m.getView().constructor)({ center: [0, 0], zoom: 4, rotation: 1 }))');
		await expect(compass(h)).toHaveAttribute('data-bearing', '303');
		await h.set('hide', true);
		await expect(btn(h, /Reset to north/)).toBeDisabled();
		await expect(btn(h, 'Follow device heading')).toBeDisabled();
	});

	const orient = (h: Harness, type: string, init: Record<string, unknown>) =>
		h.page.evaluate(([t, i]) => { const e: any = new Event(t as string); Object.assign(e, i); window.dispatchEvent(e); }, [type, init] as const);
	const stubPermission = (h: Harness, body: string) => h.page.evaluate((src) => {
		const w = window as any;
		if (!w.__stubbed) { w.__doeReq = w.DeviceOrientationEvent.requestPermission; w.__stubbed = true; }
		w.DeviceOrientationEvent.requestPermission = new Function(`return (${src})`)();
	}, body);
	const unstub = (h: Harness) => h.page.evaluate(() => {
		const w = window as any;
		if (w.__doeSaved) { w.DeviceOrientationEvent = w.__doeSaved; w.__doeSaved = undefined; }
		w.__stubbed = false;
		if (w.__doeReq === undefined) delete w.DeviceOrientationEvent.requestPermission; else w.DeviceOrientationEvent.requestPermission = w.__doeReq;
	});
	const status = async (h: Harness) => (await h.events('status')).map((e) => e.args[0]);

	test('heading-up follows deviceorientationabsolute and stops when turned off', async ({ h }) => {
		await mountControls(h, { which: 'compass', reveal: 'always', extra: true });
		const toggle = btn(h, 'Follow device heading');
		await expect(toggle).toHaveAttribute('aria-pressed', 'false');
		await toggle.click();
		await expect(compass(h)).toHaveAttribute('data-heading', 'active');
		await expect(toggle).toHaveAttribute('aria-pressed', 'true');
		expect(await status(h)).toEqual(['active']);
		await orient(h, 'deviceorientationabsolute', { alpha: 90, absolute: true }); // facing 270 degrees
		await expect.poll(() => rotationOf(h)).toBeCloseTo((-270 * Math.PI) / 180, 5);
		await expect(compass(h)).toHaveAttribute('data-bearing', '270');
		// readings that carry no absolute heading are ignored
		await orient(h, 'deviceorientation', { alpha: 10, absolute: false });
		await orient(h, 'deviceorientationabsolute', { alpha: null, absolute: true });
		expect(await rotationOf(h)).toBeCloseTo((-270 * Math.PI) / 180, 5);
		await toggle.click();
		await expect(compass(h)).toHaveAttribute('data-heading', 'off');
		await orient(h, 'deviceorientationabsolute', { alpha: 180, absolute: true });
		expect(await rotationOf(h)).toBeCloseTo((-270 * Math.PI) / 180, 5);
	});

	test('iOS compass heading is used directly, and clicking the compass leaves heading-up', async ({ h }) => {
		await mountControls(h, { which: 'compass', reveal: 'always', extra: true });
		await stubPermission(h, 'async () => "granted"');
		try {
			await btn(h, 'Follow device heading').click();
			await expect(compass(h)).toHaveAttribute('data-heading', 'active');
			await orient(h, 'deviceorientation', { webkitCompassHeading: 90 });
			await expect.poll(() => rotationOf(h)).toBeCloseTo(-Math.PI / 2, 5);
			await btn(h, /Reset to north/).click();
			await expect(compass(h)).toHaveAttribute('data-heading', 'off');
			expect(await h.val('headingUp')).toBe(false);
			await expect.poll(() => rotationOf(h)).toBeCloseTo(0, 3);
		} finally { await unstub(h); }
	});

	test('a refused or failing permission request turns heading-up off and reports denied', async ({ h }) => {
		await mountControls(h, { which: 'compass', reveal: 'always', extra: true });
		try {
			for (const body of ['async () => "denied"', 'async () => { throw new Error("not a gesture"); }']) {
				await stubPermission(h, body);
				await btn(h, 'Follow device heading').click();
				await expect(compass(h)).toHaveAttribute('data-heading', 'denied');
				await expect(btn(h, 'Follow device heading')).toHaveAttribute('aria-pressed', 'false');
				expect(await h.val('headingUp')).toBe(false);
				await orient(h, 'deviceorientationabsolute', { alpha: 90, absolute: true });
				expect(await rotationOf(h)).toBe(0);
				await h.page.evaluate(() => {}); // next round
			}
			expect((await status(h)).every((s) => s === 'denied')).toBe(true);
		} finally { await unstub(h); }
	});

	test('without the orientation API it degrades to north-up and reports unavailable', async ({ h }) => {
		await mountControls(h, { which: 'compass', reveal: 'always', extra: true });
		await h.page.evaluate(() => { const w = window as any; w.__doeSaved = w.DeviceOrientationEvent; delete w.DeviceOrientationEvent; });
		try {
			await btn(h, 'Follow device heading').click();
			await expect(compass(h)).toHaveAttribute('data-heading', 'unavailable');
			expect(await h.val('headingUp')).toBe(false);
			expect(await status(h)).toEqual(['unavailable']);
		} finally { await unstub(h); }
	});

	test('a permission answer that arrives after heading-up was switched off is ignored', async ({ h }) => {
		await mountControls(h, { which: 'compass', reveal: 'always', extra: false });
		try {
			for (const answer of ['granted', 'denied']) {
				await stubPermission(h, `() => new Promise((r) => setTimeout(() => r("${answer}"), 150))`);
				await h.set('headingUp', true);
				await h.settle(30);
				await h.set('headingUp', false);
				await h.settle(300);
				await orient(h, 'deviceorientationabsolute', { alpha: 90, absolute: true });
				expect(await rotationOf(h)).toBe(0);
				expect(await status(h)).toEqual([]);
			}
		} finally { await unstub(h); }
	});

	test('heading-up ends when the map goes away', async ({ h }) => {
		await mountControls(h, { which: 'compass', reveal: 'always', extra: false });
		await h.set('headingUp', true);
		await expect(compass(h)).toHaveAttribute('data-heading', 'active');
		await h.set('hide', true);
		await expect(compass(h)).toHaveAttribute('data-heading', 'off');
	});
});

test.describe('Attribution', () => {
	const at = (h: Harness) => h.stage.locator('.at');

	test('lists the attributions of the visible layers, links included', async ({ h }) => {
		await mountControls(h, { which: 'attribution', reveal: 'always', extra: false });
		await expect(at(h)).toBeVisible();
		await expect(at(h)).toContainText('Example data');
		await expect(at(h)).toContainText('Second source');
		await expect(at(h)).not.toContainText('Hidden source');
		await expect(at(h).getByRole('link', { name: 'Example data' })).toHaveAttribute('href', 'https://example.com/data');
		expect(await at(h).locator('span').count()).toBe(2);
	});

	test('follows layer visibility', async ({ h }) => {
		await mountControls(h, { which: 'attribution', reveal: 'always', extra: false });
		await view(h, 'm.getLayers().item(1).setVisible(true)');
		await expect(at(h)).toContainText('Hidden source');
		await view(h, 'm.getLayers().item(0).setVisible(false); m.getLayers().item(1).setVisible(false)');
		await expect(at(h)).toHaveCount(0);
	});

	test('shows nothing before the map has rendered, and without a map', async ({ h }) => {
		await h.mount('MapControls', { which: 'attribution', reveal: 'always', extra: false }, { props: { noTarget: true } });
		await ready(h);
		await expect(at(h)).toHaveCount(0);
		await h.clear();
		await mountControls(h, { which: 'attribution', reveal: 'always', extra: false });
		await expect(at(h)).toBeVisible();
		await h.set('hide', true);
		await expect(at(h)).toHaveCount(0);
	});
});

test.describe('cleanup', () => {
	test('unmounting leaves no listeners on the map, its view, the document or the window', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			w.__net = {} as Record<string, number>;
			const wrap = (t: EventTarget, label: string) => {
				const add = t.addEventListener.bind(t), rem = t.removeEventListener.bind(t);
				t.addEventListener = ((type: string, ...a: any[]) => { w.__net[`${label}:${type}`] = (w.__net[`${label}:${type}`] ?? 0) + 1; return (add as any)(type, ...a); }) as any;
				t.removeEventListener = ((type: string, ...a: any[]) => { w.__net[`${label}:${type}`] = (w.__net[`${label}:${type}`] ?? 0) - 1; return (rem as any)(type, ...a); }) as any;
				return () => { t.addEventListener = add as any; t.removeEventListener = rem as any; };
			};
			w.__unwrap = [wrap(window, 'window'), wrap(document, 'document'), wrap(document.documentElement, 'html')];
		});
		try {
			await h.mount('MapControls', { which: 'all', reveal: 'proximity', extra: true });
			await ready(h);
			await btn(h, 'Follow device heading').click();
			await expect(h.stage.locator('.cp')).toHaveAttribute('data-heading', 'active');
			await expect(h.stage.locator('.sb')).toBeVisible();
			await expect(h.stage.locator('.at')).toBeVisible();
			const listening = await h.page.evaluate(() => {
				const m = (window as any).__olmap;
				const v = m.getView();
				(window as any).__refs = { m, v };
				return ['change:center', 'change:resolution', 'change:rotation'].map((t) => v.getListeners(t)?.length ?? 0).concat(m.getListeners('rendercomplete')?.length ?? 0, m.getListeners('change:view')?.length ?? 0);
			});
			expect(listening.every((n: number) => n > 0)).toBe(true);
			await h.page.evaluate(() => (window as any).__h.clear());
			const left = await h.page.evaluate(() => {
				const { m, v } = (window as any).__refs;
				const net = (window as any).__net as Record<string, number>;
				return {
					view: ['change:center', 'change:resolution', 'change:rotation'].map((t) => v.getListeners(t)?.length ?? 0),
					map: [m.getListeners('rendercomplete')?.length ?? 0, m.getListeners('change:view')?.length ?? 0],
					net: Object.fromEntries(Object.entries(net).filter(([k]) => /pointermove|pointerleave|deviceorientation/.test(k)))
				};
			});
			expect(left.view).toEqual([0, 0, 0]);
			expect(left.map).toEqual([0, 1]); // rendercomplete: none; change:view: only OpenLayers' own
			expect(Object.keys(left.net).length).toBeGreaterThan(0);
			for (const [k, n] of Object.entries(left.net)) expect(n, k).toBe(0);
		} finally {
			await h.page.evaluate(() => { for (const u of (window as any).__unwrap) u(); });
		}
	});
});
