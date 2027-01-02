import { test, expect, expectNoAxeViolations, withFreshPage, originOf, type Harness } from './fixtures';
import { mountApp, changes } from './network-helpers';

/**
 * #447: the Network keyboard model, the screen-reader list and announcements, presence (peer cursors and selections, oncursor) and the
 * rendering paths (levels of detail, themes, device pixel ratio). The small chart: boxes a (0,0), b (300,0), c (300,200); a locked circle
 * d (0,200); a theme line at y 400; links ab and bc.
 */

const app = (h: Harness) => h.stage.locator('[role="application"]');
const call = (h: Harness, m: string, ...a: unknown[]) => h.page.evaluate(([mm, aa]) => (window as any).__h.call(mm, ...(aa as unknown[])), [m, a] as const);
const active = async (h: Harness) => {
	const id = await app(h).getAttribute('aria-activedescendant');
	return id ? (await h.stage.locator(`[id="${id}"]`).innerText()).split('\n')[0] : null;
};
const live = (h: Harness) => h.stage.locator('[aria-live="polite"]');

test.describe('keyboard', () => {
	test('arrows move focus spatially and set aria-activedescendant; Shift extends, Space toggles, Escape clears; Enter activates', async ({ h }) => {
		await mountApp(h);
		await app(h).focus();
		expect(await app(h).getAttribute('aria-activedescendant')).toBeNull();
		// with nothing focused the first arrow picks the item nearest the middle of the view
		await h.page.keyboard.press('ArrowRight');
		expect(await active(h)).not.toBeNull();
		await call(h, 'focusItem', 'a');
		expect(await active(h)).toBe('Alpha');
		await h.page.keyboard.press('ArrowRight');
		expect(await active(h)).toBe('Bravo');
		await h.page.keyboard.press('ArrowDown');
		expect(await active(h)).toBe('Charlie');
		await h.page.keyboard.press('ArrowLeft');
		expect(await active(h)).toBe('Delta');
		await h.page.keyboard.press('ArrowUp');
		expect(await active(h)).toBe('Alpha');
		// nothing further up: focus stays
		await h.page.keyboard.press('ArrowUp');
		expect(await active(h)).toBe('Alpha');
		expect(await h.val('selection')).toEqual([]);
		await h.page.keyboard.press('Space');
		expect(await h.val('selection')).toEqual(['a']);
		await expect(live(h)).toHaveText('1 selected');
		await h.page.keyboard.press('Shift+ArrowRight');
		await h.page.keyboard.press('Shift+ArrowDown');
		expect(await h.val('selection')).toEqual(['a', 'b', 'c']);
		await expect(live(h)).toHaveText('3 selected');
		await h.page.keyboard.press('Space');
		expect(await h.val('selection')).toEqual(['a', 'b']);
		await expect(h.stage.locator('ul.sr-only > li').nth(1)).toContainText('Bravo, selected');
		await h.page.keyboard.press('Enter');
		expect((await h.events('activate')).map((e) => e.args[0])).toEqual([{ type: 'entity', id: 'c' }]);
		await h.page.keyboard.press('Escape');
		expect(await h.val('selection')).toEqual([]);
		// Escape with nothing to do, and keys the chart does not use, are left to the page; so is Shift+Tab on an entity (Tab itself goes to
		// the focused entity's links first, #447 review: Charlie has one)
		const key = (k: string, shiftKey = false) => app(h).evaluate((el, [kk, s]) => !el.dispatchEvent(new KeyboardEvent('keydown', { key: kk as string, shiftKey: s as boolean, bubbles: true, cancelable: true })), [k, shiftKey] as const);
		expect([await key('Escape'), await key('q'), await key('Tab', true)]).toEqual([false, false, false]);
		expect(await key('Tab')).toBe(true);
		expect(await active(h)).toBe('Bravo to Charlie');
		expect(await key('Tab')).toBe(false);
		expect(await changes(h)).toEqual([]);
	});

	test('the theme line is reached by the arrows at the middle of the view; hidden items are skipped and not listed', async ({ h }) => {
		await mountApp(h, {}, { emphasis: { hidden: ['b'] } });
		await call(h, 'focusItem', 'd');
		await h.page.keyboard.press('ArrowDown');
		expect(await active(h)).toBe('Line');
		await call(h, 'focusItem', 'a');
		await h.page.keyboard.press('ArrowRight');
		expect(await active(h)).toBe('Charlie');
		await expect(h.stage.locator('ul.sr-only > li')).toHaveCount(4);
		await expect(h.stage.locator('ul.sr-only')).not.toContainText('Bravo');
		// a hidden item cannot be focused through the API either
		await call(h, 'focusItem', 'b');
		expect(await active(h)).toBe('Charlie');
	});

	test('Ctrl+arrows nudge the selection by one unit, with Shift by one grid cell; theme lines only move vertically; locked items stay', async ({ h }) => {
		await mountApp(h, {}, { grid: { size: 20, snap: true } });
		await call(h, 'focusItem', 'a');
		await h.page.keyboard.press('Space');
		await h.page.keyboard.press('Control+ArrowRight');
		await h.page.keyboard.press('Control+Shift+ArrowDown');
		await h.page.keyboard.press('Meta+ArrowLeft');
		await h.page.keyboard.press('Control+ArrowUp');
		const cs = await changes(h);
		expect(cs.map((c) => [c.phase, c.origin, c.action])).toEqual(Array(4).fill(['once', 'keyboard', 'nudge']));
		expect(cs.map((c) => c.ops)).toEqual([[{ op: 'move', id: 'a', x: 1, y: 0 }], [{ op: 'move', id: 'a', x: 1, y: 20 }], [{ op: 'move', id: 'a', x: 0, y: 20 }], [{ op: 'move', id: 'a', x: 0, y: 19 }]]);
		// a theme line moved sideways: the key is used, nothing is reported
		await h.set('selection', ['line', 'd']);
		await h.page.keyboard.press('Control+ArrowRight');
		expect((await changes(h)).length).toBe(4);
		await h.page.keyboard.press('Control+ArrowDown');
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'move', id: 'line', y: 401 }]);
		// only locked items: not used
		await h.set('selection', ['d']);
		expect(await app(h).evaluate((el) => !el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', ctrlKey: true, bubbles: true, cancelable: true })))).toBe(false);
	});

	test('L starts a link from the focused item: the arrows pick the other end, Enter adds it, Escape cancels', async ({ h }) => {
		await mountApp(h, { reid: true });
		await call(h, 'focusItem', 'a');
		await h.page.keyboard.press('l');
		await expect(live(h)).toHaveText('Linking from Alpha: arrows pick the other end, Enter links, Escape cancels');
		let cs = await changes(h);
		expect(cs[0]).toMatchObject({ phase: 'begin', origin: 'keyboard', action: 'add-link', ops: [] });
		// Enter on the start item does nothing; L again does nothing
		await h.page.keyboard.press('Enter');
		await h.page.keyboard.press('L');
		expect((await changes(h)).length).toBe(1);
		// arrows during a link move focus without changing the selection, even with Shift
		await h.page.keyboard.press('Shift+ArrowRight');
		expect(await h.val('selection')).toEqual([]);
		await h.page.keyboard.press('ArrowDown');
		expect(await active(h)).toBe('Charlie');
		await h.page.keyboard.press('Enter');
		cs = await changes(h);
		expect(cs.at(-1)).toEqual({ phase: 'end', gesture: cs[0].gesture, origin: 'keyboard', action: 'add-link', ops: [{ op: 'add', type: 'link', item: { id: expect.stringMatching(/^app-/), from: 'a', to: 'c', meta: { by: 'app' } } }] });
		expect(await h.val('selection')).toEqual([cs.at(-1)!.ops[0].item.id]);
		expect((await h.events('create'))[0].args[1]).toBe('keyboard');

		// to a theme line: the end lands under the start; from a theme line: the start is at the middle of the view
		await call(h, 'focusItem', 'd');
		await h.page.keyboard.press('l');
		await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('Enter');
		expect((await changes(h)).at(-1)!.ops[0].item).toMatchObject({ from: 'd', to: { id: 'line', x: 30 } });
		await h.page.keyboard.press('l');
		await h.page.keyboard.press('ArrowUp');
		await h.page.keyboard.press('Enter');
		expect((await changes(h)).at(-1)!.ops[0].item).toMatchObject({ from: { id: 'line', x: expect.any(Number) } });

		// Escape cancels and keeps the selection
		await call(h, 'focusItem', 'b');
		const sel = await h.val('selection');
		await h.page.keyboard.press('l');
		await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('Escape');
		expect((await changes(h)).at(-1)).toMatchObject({ phase: 'cancel', ops: [], origin: 'keyboard' });
		expect(await h.val('selection')).toEqual(sel);
		// the start item removed remotely mid-link cancels it
		await call(h, 'focusItem', 'b');
		await h.page.keyboard.press('l');
		await h.set('remote', [{ op: 'remove', id: 'ab', type: 'link' }, { op: 'remove', id: 'bc', type: 'link' }, { op: 'remove', id: 'b', type: 'entity' }]);
		await expect.poll(async () => (await changes(h)).at(-1)!.phase).toBe('cancel');
		expect(await app(h).getAttribute('aria-activedescendant')).toBeNull();
		// without focus, L is not used
		expect(await app(h).evaluate((el) => !el.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', bubbles: true, cancelable: true })))).toBe(false);
	});

	test('F2 edits the focused item, or the only selected one; nothing when read-only', async ({ h }) => {
		await mountApp(h);
		await app(h).focus();
		expect(await app(h).evaluate((el) => !el.dispatchEvent(new KeyboardEvent('keydown', { key: 'F2', bubbles: true, cancelable: true })))).toBe(false);
		await h.set('selection', ['bc']);
		await h.page.keyboard.press('F2');
		await expect(h.stage.getByRole('textbox', { name: 'Label' })).toHaveValue('');
		await h.page.keyboard.press('Escape');
		await expect(app(h)).toBeFocused();
		await mountApp(h, {}, { readonly: true });
		await call(h, 'focusItem', 'a');
		await call(h, 'editLabel', 'a');
		await h.page.keyboard.press('F2');
		await expect(h.stage.getByRole('textbox')).toHaveCount(0);
	});
});

test.describe('screen readers', () => {
	test('the list mirrors the chart: names, links under their source, selection and peers; it follows remote changes', async ({ h }) => {
		await h.mount('Network', { sample: 'small', peers: true, selection: 'many' });
		const items = h.stage.locator('ul.sr-only > li');
		await expect(items).toHaveCount(5);
		await expect(items.nth(0)).toContainText('Alpha, selected');
		await expect(items.nth(0)).toContainText('Alpha to Bravo: ab, selected');
		await expect(items.nth(1)).toContainText('Bravo to Charlie');
		await expect(app(h)).toHaveAttribute('aria-roledescription', 'network chart');
		await expect(app(h)).toHaveAttribute('aria-label', 'Investigation chart');
		const help = await app(h).getAttribute('aria-describedby');
		await expect(h.stage.locator(`[id="${help}"]`)).toContainText('Arrow keys move between items');
		await expect(h.stage.locator('canvas')).toHaveAttribute('aria-hidden', 'true');
		await expect(app(h)).toHaveAttribute('data-renderer', 'canvas');
		await h.set('entities', [{ id: 'a', kind: 'box', x: 0, y: 0, width: 100, height: 40 }, { id: 'b', kind: 'icon', icon: 'user', x: 200, y: 0, label: 'Bee' }]);
		await expect(items).toHaveCount(2);
		await expect(items.nth(0)).toContainText('Unnamed item, selected');
		await expect(items.nth(0)).toContainText('Unnamed item to Bee');
	});

	test('changes from other users are announced politely and throttled; our own are not', async ({ h }) => {
		await mountApp(h);
		await h.set('remote', [{ op: 'add', type: 'entity', item: { id: 'e', kind: 'box', x: 600, y: 0, width: 80, height: 40 } }]);
		await expect(live(h)).toHaveText('1 added, 0 changed, 0 removed');
		const t0 = Date.now();
		await h.set('remote', [{ op: 'set', id: 'a', type: 'entity', patch: { label: 'A' } }]);
		await h.set('remote', [{ op: 'remove', id: 'e', type: 'entity' }]);
		// coalesced: only the latest batch is said, no sooner than 1.5 s after the previous announcement
		await expect(live(h)).toHaveText('0 added, 0 changed, 1 removed', { timeout: 4000 });
		expect(Date.now() - t0).toBeGreaterThan(1000);
		await call(h, 'focusItem', 'c');
		await h.page.keyboard.press('Control+ArrowRight');
		await h.settle(1700);
		await expect(live(h)).toHaveText('0 added, 0 changed, 1 removed');
	});

	test('French labels throughout', async ({ h }) => {
		await h.mount('Network', { sample: 'small', labels: true, selection: 'one' });
		await expect(app(h)).toHaveAttribute('aria-roledescription', 'réseau');
		await expect(h.stage.locator('ul.sr-only')).toHaveAttribute('aria-label', 'Éléments du réseau');
		await expect(h.stage.locator('ul.sr-only > li').first()).toContainText('Alpha, sélectionné');
		await expect(h.stage.locator('ul.sr-only > li').first()).toContainText('de Alpha à Bravo');
	});

	for (const combo of [{ sample: 'kinds', selection: 'many', peers: true, emphasis: true }, { sample: 'small', readonly: true, grid: true, labels: true }]) {
		test(`axe-clean: ${JSON.stringify(combo)}`, async ({ h }) => {
			await h.mount('Network', combo);
			await app(h).focus();
			await h.page.keyboard.press('ArrowRight');
			await expectNoAxeViolations(h);
		});
	}
});

/** The canvas pixels (device pixels) around a chart point, as [r,g,b,a] quadruples. */
async function pixelsAt(h: Harness, p: { x: number; y: number }, r = 10) {
	const c = await call(h, 'toClient', p) as { x: number; y: number };
	return h.stage.locator('canvas').evaluate((el: HTMLCanvasElement, [cx, cy, rr]) => {
		const b = el.getBoundingClientRect();
		const k = el.width / b.width;
		const x = Math.round((cx - b.left - rr) * k), y = Math.round((cy - b.top - rr) * k), s = Math.round(rr * 2 * k);
		const d = el.getContext('2d')!.getImageData(Math.max(0, x), Math.max(0, y), s, s).data;
		const out: number[][] = [];
		for (let i = 0; i < d.length; i += 4) out.push([d[i], d[i + 1], d[i + 2], d[i + 3]]);
		return out;
	}, [c.x, c.y, r] as const);
}
const near = (px: number[][], [r, g, b]: number[], tol = 40) => px.some((q) => Math.abs(q[0] - r) + Math.abs(q[1] - g) + Math.abs(q[2] - b) < tol && q[3] > 200);

test.describe('presence', () => {
	test('peer cursors and selections draw in the peer colour; an unsafe colour falls back without error', async ({ h }) => {
		await h.mount('Network', { sample: 'kinds', peers: true });
		await h.settle(100);
		expect(near(await pixelsAt(h, { x: 200, y: 150 }, 14), [0xb3, 0x26, 0x1e])).toBe(true);
		// Grace selects p1: a ring in her colour around it
		await expect(h.stage.locator('ul.sr-only > li').first()).toContainText('Ada Brook, selected by Grace');
		// the third peer's cursor is still drawn (in the fallback colour)
		const px = await pixelsAt(h, { x: 400, y: 500 }, 14);
		expect(px.some((q) => q[3] > 200)).toBe(true);
	});

	test('oncursor reports the pointer in chart units at most once a frame, and null when it leaves', async ({ h }) => {
		await h.mount('Network', { sample: 'small', peers: true });
		const target = await call(h, 'toClient', { x: 100, y: 120 }) as { x: number; y: number };
		await h.stage.locator('canvas').evaluate((el, t) => {
			for (let i = 0; i < 20; i++) el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientX: t.x - 20 + i, clientY: t.y }));
		}, { x: target.x + 1, y: target.y });
		await h.settle(120);
		const ev = (await h.events('cursor')).map((e) => e.args[0] as { x: number; y: number } | null);
		expect(ev).toHaveLength(1);
		expect(ev[0]!.x).toBeCloseTo(100, 0);
		expect(ev[0]!.y).toBeCloseTo(120, 0);
		await h.stage.locator('canvas').dispatchEvent('pointerleave');
		await h.settle(120);
		expect((await h.events('cursor')).at(-1)!.args[0]).toBeNull();
	});
});

test.describe('rendering', () => {
	test('every level of detail draws, light and dark, and the frame budget is recorded as a User Timing measure', async ({ h }) => {
		await h.page.evaluate(() => { const w = window as any; w.__frames = 0; new PerformanceObserver((l) => { w.__frames += l.getEntriesByName('truss-network:frame').length; }).observe({ entryTypes: ['measure'] }); });
		await h.mount('Network', { sample: 'kinds', peers: true, selection: 'many', emphasis: true, grid: true });
		const ink = async () => {
			await h.settle(250);
			return h.stage.locator('canvas').evaluate((el: HTMLCanvasElement) => {
				const d = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data;
				const set = new Set<number>();
				for (let i = 0; i < d.length; i += 64) set.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
				return set.size;
			});
		};
		const detail = await ink();
		expect(detail).toBeGreaterThan(20);
		for (const z of [0.6, 0.4, 0.2, 0.1, 0.03, 3, 8]) {
			await call(h, 'zoomTo', z);
			expect(await ink()).toBeGreaterThan(1);
		}
		await h.page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
		await call(h, 'fit', undefined, { animate: false });
		expect(await ink()).toBeGreaterThan(20);
		const frames = await h.page.evaluate(() => (window as any).__frames as number);
		// measured, then cleared: the buffer does not grow
		expect(await h.page.evaluate(() => performance.getEntriesByName('truss-network:frame').length)).toBe(0);
		expect(frames).toBeGreaterThan(5);
	});

	test('a device pixel ratio of 2 doubles the backing store; renderer "webgl" falls back to canvas', async ({ browser, h }) => {
		await withFreshPage(browser, originOf(h), async (p) => {
			await p.mount('Network', { sample: 'small' }, { props: { renderer: 'webgl' } });
			const c = p.stage.locator('canvas');
			const [w, cw] = await c.evaluate((el: HTMLCanvasElement) => [el.width, el.getBoundingClientRect().width]);
			expect(w).toBe(Math.round(cw * 2));
			await expect(p.stage.locator('[role="application"]')).toHaveAttribute('data-renderer', 'canvas');
		}, { deviceScaleFactor: 2 });
	});

	test('a resize redraws at the new size', async ({ h }) => {
		await h.mount('Network', { sample: 'small' });
		const c = h.stage.locator('canvas');
		const w0 = await c.evaluate((el: HTMLCanvasElement) => el.width);
		await h.stage.evaluate((el) => { (el as HTMLElement).style.width = '500px'; });
		await expect.poll(() => c.evaluate((el: HTMLCanvasElement) => el.width)).not.toBe(w0);
		await expect.poll(() => c.evaluate((el: HTMLCanvasElement) => el.width - Math.round(el.getBoundingClientRect().width * devicePixelRatio))).toBe(0);
	});
});

/**
 * #447 review: a link with a hidden end is not drawn, and nothing of it is: no selection outline, no peer outline or name tag, no focus ring,
 * no handles, nothing in an export's overlays. Link ab runs along y 30 from a (x 120) to b (x 300); b is the end hidden.
 */
test.describe('a link with a hidden end', () => {
	const mid = { x: 210, y: 30 };
	/** Inside the selection outline (4 units wide on the line), outside the line itself (1.5 wide) and its label (at the middle). */
	const edge = { x: 160, y: 31.5 };
	const blank = (px: number[][]) => px.every((q) => q[3] === 0);
	const inked = (px: number[][]) => px.some((q) => q[3] > 200);
	const hide = async (h: Harness, ids: string[]) => {
		await h.set('emphasis', { hidden: ids });
		await h.settle(80);
	};

	test('its selection has no outline and no handles; unhiding the end brings them back', async ({ h }) => {
		await mountApp(h, {}, { emphasis: { hidden: [] } });
		await h.set('selection', ['ab']);
		await h.settle(80);
		expect(inked(await pixelsAt(h, edge, 0.5))).toBe(true);
		await hide(h, ['b']);
		expect(blank(await pixelsAt(h, mid, 14))).toBe(true);
		// no bend handle either: a drag from the middle of where the link was adds no bend (it pans; without inertia, and the view is put back)
		const a = await call(h, 'toClient', mid) as { x: number; y: number };
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		try {
			await h.page.mouse.move(a.x, a.y);
			await h.page.mouse.down();
			for (let i = 1; i <= 4; i++) await h.page.mouse.move(a.x, a.y + 25 * i);
			await h.page.mouse.up();
		} finally {
			await h.page.emulateMedia({ reducedMotion: null });
		}
		expect((await changes(h)).filter((c) => c.action === 'bend')).toEqual([]);
		await h.set('viewport', { x: -50, y: -50, zoom: 1 });
		await h.set('selection', ['ab']);
		await hide(h, []);
		expect(inked(await pixelsAt(h, edge, 0.5))).toBe(true);
		// that pixel is the outline's, not the line's
		await h.set('selection', []);
		await h.settle(80);
		expect(inked(await pixelsAt(h, edge, 0.5))).toBe(false);
	});

	test('a peer selecting it draws no outline and no name tag', async ({ h }) => {
		const peers = [{ peer: 'u1', name: 'Grace', color: '#b3261e', cursor: null, selection: ['ab'] }];
		await mountApp(h, {}, { emphasis: { hidden: ['b'] }, peers });
		await h.settle(80);
		expect(blank(await pixelsAt(h, mid, 14))).toBe(true);
		await hide(h, []);
		expect(near(await pixelsAt(h, mid, 14), [0xb3, 0x26, 0x1e])).toBe(true);
	});

	test('focus on it draws no ring and is dropped: Space selects nothing, the arrows start afresh', async ({ h }) => {
		await mountApp(h, {}, { emphasis: { hidden: [] } });
		await app(h).focus();
		await call(h, 'focusItem', 'a');
		await h.page.keyboard.press('Tab');
		expect(await active(h)).toBe('Alpha to Bravo: ab');
		await hide(h, ['b']);
		expect(blank(await pixelsAt(h, mid, 14))).toBe(true);
		expect(await app(h).getAttribute('aria-activedescendant')).toBeNull();
		await h.page.keyboard.press('Space');
		expect(await h.val('selection')).toEqual([]);
		// nor does F2 (on the focus, or on the selected link), or editLabel, open the label editor over nothing
		await h.page.keyboard.press('F2');
		await h.set('selection', ['ab']);
		await h.page.keyboard.press('F2');
		await call(h, 'editLabel', 'ab');
		await h.settle(80);
		await expect(h.stage.locator('.edit')).toHaveCount(0);
		await h.set('selection', []);
		await h.page.keyboard.press('ArrowRight');
		expect(['Alpha', 'Charlie', 'Delta', 'Line']).toContain(await active(h));
		// and Tab from Alpha skips it
		await call(h, 'focusItem', 'a');
		expect(await app(h).evaluate((el) => !el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })))).toBe(false);
		expect(await active(h)).toBe('Alpha');
	});

	test('exports with overlays draw no outline for it (SVG, and the PNG of the viewport)', async ({ h }) => {
		const peers = [{ peer: 'u1', name: 'Grace', color: '#b3261e', cursor: null, selection: ['ab'] }];
		await mountApp(h, {}, { emphasis: { hidden: ['b'] }, peers: [] });
		await call(h, 'keep');
		const svg = async () => {
			const r = await call(h, 'exportSvg', { overlays: true }) as { ok: boolean; value: string };
			return h.page.evaluate((src) => new DOMParser().parseFromString(src, 'image/svg+xml').querySelectorAll('*').length + '|' + src.includes('>Grace<'), r.value);
		};
		// the PNG of the viewport, at scale 1 on a transparent background: the pixels around the link's middle
		const png = () => h.page.evaluate(async ([x, y]) => {
			const b: Blob = await (window as any).__net.exportPng({ scope: 'viewport', overlays: true, background: 'transparent', scale: 1 });
			const bmp = await createImageBitmap(b);
			const c = document.createElement('canvas');
			[c.width, c.height] = [bmp.width, bmp.height];
			const ctx = c.getContext('2d')!;
			ctx.drawImage(bmp, 0, 0);
			const d = ctx.getImageData(x - 10, y - 10, 20, 20).data;
			const out: number[][] = [];
			for (let i = 0; i < d.length; i += 4) out.push([d[i], d[i + 1], d[i + 2], d[i + 3]]);
			return out;
		}, [mid.x + 50, mid.y + 50] as const);
		const plain = await svg();
		await h.set('selection', ['ab']);
		await h.set('peers', peers);
		await h.settle(80);
		expect(await svg()).toBe(plain);
		expect(blank(await png())).toBe(true);
		await hide(h, []);
		expect(await svg()).not.toBe(plain);
		expect(inked(await png())).toBe(true);
	});
});
