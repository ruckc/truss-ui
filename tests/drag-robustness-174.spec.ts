import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import type { Harness } from './fixtures';

// ───────────────────────────── #174 phase 1: every core pointer drag ends, cancels and cleans up the same way (real mouse, touch and pen)

type Box = { x: number; y: number; width: number; height: number };
type Rig = {
	name: string;
	mount: (h: Harness) => Promise<void>;
	/** The element the press lands on (its centre). */
	handle: (h: Harness) => Locator;
	/** Two successive pointer offsets from the press point; the second one is well outside the handle. */
	moves: (h: Harness, b: Box) => Promise<[[number, number], [number, number]]> | [[number, number], [number, number]];
	/** Everything observable about the drag (live and committed). */
	state: (h: Harness) => Promise<string>;
	/** A cancelled or interrupted drag puts everything back (the drag only commits on release). */
	revert?: boolean;
	viewport?: { width: number; height: number };
};

const attr = (l: Locator, a: string) => l.getAttribute(a);
const items = (h: Harness) => h.stage.locator('.reorder > li');

const rigs: Rig[] = [
	{
		name: 'GridLayout',
		mount: (h) => h.mount('GridLayout', { cols: 12, editable: true, handle: false, breakpoints: false, withStatic: false }),
		handle: (h) => h.stage.locator('.tile[data-id="a"] .tilebox'),
		moves: () => [[90, 0], [230, 0]],
		state: (h) => h.stage.locator('.tile').evaluateAll((els) => els.map((e) => `${(e as HTMLElement).dataset.id}${(e as HTMLElement).dataset.x},${(e as HTMLElement).dataset.y}`).join(' ')),
		revert: true
	},
	{
		name: 'ReorderList',
		mount: (h) => h.mount('ReorderList', { buttons: false, handles: true, selected: 'none', count: 3 }),
		handle: (h) => items(h).first().locator('.grip'),
		moves: () => [[0, 50], [0, 100]],
		state: (h) => items(h).evaluateAll((els) => els.map((e) => `${e.querySelector('[data-pick]')!.getAttribute('data-pick')}:${(e as HTMLElement).dataset.drop ?? ''}`).join(' ')),
		revert: true
	},
	{
		name: 'Tabs reorder',
		mount: (h) => h.mount('Tabs', { variant: 'document', count: 4, closable: true, dirty: true, disabledTab: false, icons: false, value: 'none' }),
		handle: (h) => h.stage.locator('.tab').first(),
		moves: (_, b) => [[b.width * 1.2, 0], [b.width * 2.4, 0]],
		state: (h) => h.stage.locator('.tab').evaluateAll((els) => els.map((e) => `${(e as HTMLElement).dataset.id}:${(e as HTMLElement).dataset.drop ?? ''}`).join(' ')),
		revert: true
	},
	{
		name: 'Tree drag and drop',
		mount: (h) => h.mount('TreeAdvanced', { draggable: true, multiple: true }),
		handle: (h) => h.stage.locator('li[data-id="f0-0"]'),
		moves: async (h, b) => {
			const f2 = (await h.stage.locator('li[data-id="f2"]').boundingBox())!;
			return [[0, f2.y + f2.height * 0.5 - (b.y + b.height / 2)], [0, f2.y + 2 - (b.y + b.height / 2)]];
		},
		state: async (h) => `${await h.stage.locator('li[data-drop]').evaluateAll((els) => els.map((e) => `${(e as HTMLElement).dataset.id}:${(e as HTMLElement).dataset.drop}`).join(' '))}|${(await h.events('drop')).length}`,
		revert: true
	},
	{
		name: 'SplitPane',
		mount: (h) => h.mount('SplitPane', { orientation: 'horizontal', size: 50, minFirst: 0, defaultSize: 25 }, { width: 600 }),
		handle: (h) => h.stage.getByRole('separator'),
		moves: () => [[60, 0], [130, 0]],
		state: async (h) => String(await attr(h.stage.getByRole('separator'), 'aria-valuenow'))
	},
	{
		name: 'ImageCompare',
		mount: (h) => h.mount('ImageCompare', { source: 'url', orientation: 'horizontal', mode: 'split', fit: 'contain', rest: { 'data-testid': 'ic' } }, { width: 600 }),
		handle: (h) => h.stage.locator('.frame').first(),
		moves: () => [[80, 0], [160, 0]],
		state: async (h) => String(await attr(h.stage.getByRole('slider'), 'aria-valuenow'))
	},
	{
		name: 'Slider',
		mount: (h) => h.mount('Slider', { label: true, step: 1, bounds: '0-100' }, { width: 600 }),
		handle: (h) => h.stage.getByRole('slider'),
		moves: () => [[80, 0], [160, 0]],
		state: async (h) => String(await attr(h.stage.getByRole('slider'), 'aria-valuenow'))
	},
	{
		name: 'ColorPicker area',
		mount: async (h) => { await h.mount('ColorPicker', { value: '#1f5fbf' }); await h.stage.locator('.sw').click(); },
		handle: (h) => h.page.locator('.sv'),
		moves: () => [[40, 20], [90, -30]],
		state: (h) => h.stage.locator('input').inputValue()
	},
	{
		name: 'ColorPicker hue',
		mount: async (h) => { await h.mount('ColorPicker', { value: '#1f5fbf' }); await h.stage.locator('.sw').click(); },
		handle: (h) => h.page.locator('.rail.hue'),
		moves: () => [[40, 0], [90, 0]],
		state: (h) => h.stage.locator('input').inputValue()
	},
	{
		name: 'Shell aside grip',
		mount: (h) => h.mount('Shell', { breakpoint: 1 }),
		handle: (h) => h.stage.locator('.grip'),
		moves: () => [[-50, 0], [-110, 0]],
		state: async (h) => String(await attr(h.stage.locator('.grip'), 'aria-valuenow'))
	},
	{
		name: 'Shell sheet grip',
		mount: (h) => h.mount('Shell', { breakpoint: 840, asideNarrow: 'sheet', tall: true }, { width: 327 }),
		handle: (h) => h.stage.getByRole('separator', { name: /Resize details/ }),
		moves: () => [[0, -40], [0, -90]],
		state: async (h) => String(await attr(h.stage.getByRole('separator', { name: /Resize details/ }), 'aria-valuenow')),
		viewport: { width: 375, height: 700 }
	},
	{
		name: 'DataTable column grip',
		mount: (h) => h.mount('DataTableResize', { count: 40 }),
		handle: (h) => h.stage.getByRole('separator', { name: 'Resize Name column' }),
		moves: () => [[30, 0], [70, 0]],
		state: (h) => h.stage.locator('colgroup col').evaluateAll((els) => els.map((e) => (e as HTMLElement).style.width).join(' '))
	}
];

// ── drag plumbing
const centre = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
async function press(h: Harness, rig: Rig, o: { button?: 'left' | 'right' } = {}) {
	const b = (await rig.handle(h).boundingBox())!;
	const c = centre(b);
	await h.page.mouse.move(c.x, c.y);
	await h.page.mouse.down({ button: o.button ?? 'left' });
	const [m1, m2] = await rig.moves(h, b);
	const to = ([dx, dy]: [number, number]) => ({ x: c.x + dx, y: c.y + dy });
	return { c, b, m1: to(m1), m2: to(m2) };
}
const go = (h: Harness, p: { x: number; y: number }) => h.page.mouse.move(p.x, p.y, { steps: 6 });
const root = (h: Harness) => h.page.evaluate(() => ({ select: document.documentElement.style.userSelect, cursor: document.documentElement.style.cursor }));
/** Pointer capture is held by exactly one element while a drag runs; this drops it (the browser does it when the element is removed, say). */
const loseCapture = (h: Harness) => h.page.evaluate(() => {
	const el = [...document.querySelectorAll('*')].find((e) => e.hasPointerCapture(1));
	el?.releasePointerCapture(1);
	return !!el;
});
const cancel = (h: Harness) => h.page.evaluate(() => {
	const el = [...document.querySelectorAll('*')].find((e) => e.hasPointerCapture(1)) ?? document.body;
	el.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', bubbles: true }));
});
const withViewport = async (h: Harness, rig: Rig, run: () => Promise<void>) => {
	if (rig.viewport) await h.page.setViewportSize(rig.viewport);
	try { await run(); } finally { if (rig.viewport) await h.page.setViewportSize({ width: 1100, height: 900 }); }
};

for (const rig of rigs)
	test.describe(`drag robustness: ${rig.name}`, () => {
		test('a drag follows the pointer out of the handle, locks selection and cursor, and stops exactly on release', async ({ h }) => {
			await withViewport(h, rig, async () => {
				await rig.mount(h);
				const s0 = await rig.state(h);
				expect(await root(h)).toEqual({ select: '', cursor: '' });
				const p = await press(h, rig);
				await go(h, p.m1);
				const s1 = await rig.state(h);
				expect(s1).not.toBe(s0);
				const during = await root(h);
				expect(during.select).toBe('none');
				expect(during.cursor).not.toBe('');
				await go(h, p.m2);
				const s2 = await rig.state(h);
				expect(s2, 'still following after the pointer left the handle').not.toBe(s1);
				await h.page.mouse.up();
				expect(await root(h)).toEqual({ select: '', cursor: '' });
				const s3 = await rig.state(h);
				expect(s3).not.toBe(s0);
				await go(h, p.c);
				await go(h, p.m1);
				expect(await rig.state(h), 'nothing moves once released').toBe(s3);
			});
		});

		test('a pointercancel ends the drag: later moves and the release change nothing', async ({ h }) => {
			await withViewport(h, rig, async () => {
				await rig.mount(h);
				const s0 = await rig.state(h);
				const p = await press(h, rig);
				await go(h, p.m1);
				const s1 = await rig.state(h);
				expect(s1).not.toBe(s0);
				await cancel(h);
				expect(await root(h)).toEqual({ select: '', cursor: '' });
				const after = await rig.state(h);
				expect(after).toBe(rig.revert ? s0 : s1);
				await go(h, p.m2);
				expect(await rig.state(h)).toBe(after);
				await h.page.mouse.up();
				expect(await rig.state(h)).toBe(after);
			});
		});

		test('a lost pointer capture ends the drag: later moves and the release change nothing', async ({ h }) => {
			await withViewport(h, rig, async () => {
				await rig.mount(h);
				const s0 = await rig.state(h);
				const p = await press(h, rig);
				await go(h, p.m1);
				const s1 = await rig.state(h);
				expect(s1).not.toBe(s0);
				expect(await loseCapture(h), 'the drag holds the pointer capture').toBe(true);
				await h.page.mouse.move(p.m1.x + 1, p.m1.y);
				expect(await root(h)).toEqual({ select: '', cursor: '' });
				const after = await rig.state(h);
				expect(after).toBe(rig.revert ? s0 : s1);
				await go(h, p.m2);
				expect(await rig.state(h)).toBe(after);
				await h.page.mouse.up();
				expect(await rig.state(h)).toBe(after);
			});
		});

		test('a right-button press starts nothing', async ({ h }) => {
			await withViewport(h, rig, async () => {
				await rig.mount(h);
				const s0 = await rig.state(h);
				const p = await press(h, rig, { button: 'right' });
				await go(h, p.m1);
				await go(h, p.m2);
				expect(await rig.state(h)).toBe(s0);
				expect(await root(h)).toEqual({ select: '', cursor: '' });
				await h.page.mouse.up({ button: 'right' });
				expect(await rig.state(h)).toBe(s0);
			});
		});

		test('a drag across the surrounding text selects none of it', async ({ h }) => {
			await withViewport(h, rig, async () => {
				await rig.mount(h);
				const p = await press(h, rig);
				await go(h, p.m1);
				const st = (await h.stage.boundingBox())!;
				await go(h, { x: st.x + 4, y: st.y + 4 });
				await go(h, { x: st.x + st.width - 4, y: st.y + st.height - 4 });
				await go(h, { x: st.x + 4, y: st.y + st.height - 4 });
				expect(await h.page.evaluate(() => getSelection()!.toString())).toBe('');
				await h.page.mouse.up();
				expect(await h.page.evaluate(() => getSelection()!.toString())).toBe('');
			});
		});

		test('unmounting mid-drag leaves no document or window listeners and no styles behind', async ({ h }) => {
			await withViewport(h, rig, async () => {
				await installSpy(h);
				try {
					await rig.mount(h);
					await h.page.evaluate(() => (window as any).__spy.mark());
					const p = await press(h, rig);
					await go(h, p.m1);
					expect(await h.page.evaluate(() => (window as any).__spy.leaked().length), 'the drag listens while it runs').toBeGreaterThan(0);
					await h.clear();
					expect(await h.page.evaluate(() => (window as any).__spy.leaked())).toEqual([]);
					expect(await root(h)).toEqual({ select: '', cursor: '' });
					await go(h, p.m2); // the abandoned drag does not come back
					await h.page.mouse.up();
					expect(await root(h)).toEqual({ select: '', cursor: '' });
				} finally {
					await removeSpy(h);
				}
			});
		});
	});

/** Records the listeners added to (and not yet removed from) window, document, <html> and <body>. */
async function installSpy(h: Harness) {
	await h.page.evaluate(() => {
		const proto = EventTarget.prototype as any;
		const add = proto.addEventListener, rem = proto.removeEventListener;
		const global = (t: unknown) => t === window || t === document || t === document.documentElement || t === document.body;
		const cap = (o: unknown) => (typeof o === 'boolean' ? o : !!(o as any)?.capture);
		let live: { t: unknown; type: string; fn: unknown; c: boolean }[] = [];
		let base: typeof live = [];
		// Playwright's own injected scripts add global listeners during actions (e.g. __playwright_global_listeners_check__):
		// only listeners added by the page's code count
		const fromPlaywright = (type: string) => type.startsWith('__playwright') || /InjectedScript|UtilityScript|__playwright/.test(new Error().stack ?? '');
		proto.addEventListener = function (type: string, fn: unknown, o: unknown) {
			if (global(this) && fn && !fromPlaywright(type) && !live.some((e) => e.t === this && e.type === type && e.fn === fn && e.c === cap(o))) live.push({ t: this, type, fn, c: cap(o) });
			return add.call(this, type, fn, o);
		};
		proto.removeEventListener = function (type: string, fn: unknown, o: unknown) {
			live = live.filter((e) => !(e.t === this && e.type === type && e.fn === fn && e.c === cap(o)));
			return rem.call(this, type, fn, o);
		};
		(window as any).__spy = {
			mark: () => (base = [...live]),
			leaked: () => live.filter((e) => !base.includes(e)).map((e) => `${e.type}${e.c ? ' (capture)' : ''}`),
			restore: () => { proto.addEventListener = add; proto.removeEventListener = rem; delete (window as any).__spy; }
		};
	});
}
const removeSpy = (h: Harness) => h.page.evaluate(() => (window as any).__spy?.restore());

// ───────────────────────────── touch and pen (CDP), where the platform really cancels
for (const rig of rigs.filter((r) => ['Slider', 'SplitPane', 'Shell aside grip', 'ColorPicker area', 'ImageCompare'].includes(r.name)))
	test.describe(`touch and pen: ${rig.name}`, () => {
		test('a touch drag follows the finger, ends on touchend, and a touchcancel ends it without a release', async ({ h }) => {
			await rig.mount(h);
			const s0 = await rig.state(h);
			const b = (await rig.handle(h).boundingBox())!;
			const c = centre(b);
			const [[ax, ay], [bx, by]] = await rig.moves(h, b);
			const cdp = await h.page.context().newCDPSession(h.page);
			const t = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', x?: number, y?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: y!, id: 1 }] });
			await t('touchStart', c.x, c.y);
			await t('touchMove', c.x + ax, c.y + ay);
			await expect.poll(() => rig.state(h)).not.toBe(s0);
			const s1 = await rig.state(h);
			expect((await root(h)).select).toBe('none');
			await t('touchMove', c.x + bx, c.y + by);
			await expect.poll(() => rig.state(h)).not.toBe(s1);
			const s2 = await rig.state(h);
			await t('touchEnd');
			await expect.poll(() => root(h)).toEqual({ select: '', cursor: '' });
			await t('touchStart', c.x, c.y);
			await t('touchMove', c.x + ax, c.y + ay);
			await expect.poll(() => rig.state(h)).not.toBe(s0);
			const s3 = await rig.state(h);
			await t('touchCancel');
			await expect.poll(() => root(h)).toEqual({ select: '', cursor: '' });
			await h.page.mouse.move(c.x + bx, c.y + by, { steps: 3 }); // a mouse that wanders over the page is not the cancelled touch
			expect(await rig.state(h)).toBe(s3);
			await cdp.detach();
		});

		test('a pen drag moves and stops on release; a pen barrel press starts nothing', async ({ h }) => {
			await rig.mount(h);
			const s0 = await rig.state(h);
			const b = (await rig.handle(h).boundingBox())!;
			const c = centre(b);
			const [[ax, ay], [bx, by]] = await rig.moves(h, b);
			const cdp = await h.page.context().newCDPSession(h.page);
			const pen = (type: 'mouseMoved' | 'mousePressed' | 'mouseReleased', x: number, y: number, o: Record<string, unknown> = {}) => cdp.send('Input.dispatchMouseEvent', { type, x, y, pointerType: 'pen', ...o });
			// the barrel button reports as button 2: ignored
			await pen('mouseMoved', c.x, c.y);
			await pen('mousePressed', c.x, c.y, { button: 'right', clickCount: 1, buttons: 2 });
			await pen('mouseMoved', c.x + ax, c.y + ay, { buttons: 2 });
			expect(await rig.state(h)).toBe(s0);
			await pen('mouseReleased', c.x + ax, c.y + ay, { button: 'right', clickCount: 1 });
			// the tip is a primary press
			await pen('mouseMoved', c.x, c.y);
			await pen('mousePressed', c.x, c.y, { button: 'left', clickCount: 1, buttons: 1 });
			await pen('mouseMoved', c.x + ax, c.y + ay, { buttons: 1 });
			const s1 = await rig.state(h);
			expect(s1).not.toBe(s0);
			await pen('mouseMoved', c.x + bx, c.y + by, { buttons: 1 });
			expect(await rig.state(h)).not.toBe(s1);
			await pen('mouseReleased', c.x + bx, c.y + by, { button: 'left', clickCount: 1 });
			await expect.poll(() => root(h)).toEqual({ select: '', cursor: '' });
			const s2 = await rig.state(h);
			await pen('mouseMoved', c.x, c.y);
			expect(await rig.state(h)).toBe(s2);
			await cdp.detach();
		});
	});

// ───────────────────────────── FloatingPanel keeps itself visible while a press that started inside it is held
test.describe('drag robustness: FloatingPanel', () => {
	const mountFp = (h: Harness) => h.mount('FloatingPanel', { anchor: 'top-left', title: true, toggle: 'never', open: true, count: 1, autohide: true, edge: 10 }, { width: 700 });
	const panel = (h: Harness) => h.stage.getByTestId('fp-0');
	const opacity = (h: Harness) => panel(h).evaluate((n) => getComputedStyle(n).opacity);
	const at = async (h: Harness, x: number, y: number) => { const b = (await h.stage.getByTestId('canvas').boundingBox())!; await h.page.mouse.move(b.x + x, b.y + y); };
	const visible = (h: Harness) => expect.poll(() => opacity(h)).toBe('1');
	const hidden = (h: Harness) => expect.poll(() => opacity(h)).toBe('0');

	test('a held press keeps it visible away from the panel and the release lets it fade', async ({ h }) => {
		await mountFp(h);
		await at(h, 60, 24);
		await h.page.mouse.down();
		await at(h, 300, 300);
		await visible(h);
		await h.page.mouse.up();
		await at(h, 310, 310);
		await hidden(h);
	});

	test('a pointercancel lets it fade though the button is still down', async ({ h }) => {
		await mountFp(h);
		await at(h, 60, 24);
		await h.page.mouse.down();
		await at(h, 300, 300);
		await visible(h);
		await h.page.evaluate(() => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, pointerType: 'mouse' })));
		await at(h, 310, 310);
		await hidden(h);
		await h.page.mouse.up();
	});

	test('a right-button press does not keep it visible', async ({ h }) => {
		await mountFp(h);
		await at(h, 60, 24);
		await h.page.mouse.down({ button: 'right' });
		await at(h, 300, 300);
		await hidden(h);
		await h.page.mouse.up({ button: 'right' });
	});

	test('unmounting while pressed leaves no window or document listeners behind', async ({ h }) => {
		await installSpy(h);
		try {
			await mountFp(h);
			await h.page.evaluate(() => (window as any).__spy.mark());
			await at(h, 60, 24);
			await h.page.mouse.down();
			await at(h, 300, 300);
			await h.clear();
			expect(await h.page.evaluate(() => (window as any).__spy.leaked())).toEqual([]);
			await h.page.mouse.up();
		} finally {
			await removeSpy(h);
		}
	});
});

// ───────────────────────────── the helper itself
test.describe('startDrag', () => {
	/** A 120x60 box at a known spot whose pointerdown starts a drag; its calls are logged on window.__log. */
	const setup = (h: Harness, opts: string = '{}') =>
		h.page.evaluate((o) => {
			const w = window as any;
			const { startDrag } = w.__h.lib.drag;
			const box = document.createElement('div');
			box.id = 'dragbox';
			box.style.cssText = 'position:fixed;left:200px;top:200px;width:120px;height:60px;background:#ccc';
			document.body.append(box);
			w.__log = [];
			w.__dispose = undefined;
			box.addEventListener('pointerdown', (e: PointerEvent) => {
				const cfg = new Function(`return (${o})`)();
				w.__dispose = startDrag(e, { ...cfg, move: (ev: PointerEvent, dx: number, dy: number) => w.__log.push(['move', Math.round(dx), Math.round(dy)]), end: (ev: PointerEvent, c: boolean) => w.__log.push(['end', ev.type, c]) });
				w.__log.push(['started', !!w.__dispose]);
			});
			w.__cleanup = () => box.remove();
		}, opts);
	const log = (h: Harness) => h.page.evaluate(() => (window as any).__log as unknown[][]);
	const done = (h: Harness) => h.page.evaluate(() => { (window as any).__cleanup?.(); document.documentElement.removeAttribute('style'); });

	test('moves carry the offset from the press, the pointer is captured, and the release ends it once', async ({ h }) => {
		await setup(h, "{ cursor: 'move' }");
		await h.page.mouse.move(210, 210);
		await h.page.mouse.down();
		expect(await h.page.evaluate(() => document.getElementById('dragbox')!.hasPointerCapture(1))).toBe(true);
		await h.page.mouse.move(250, 230);
		await h.page.mouse.move(100, 400);
		expect(await root(h)).toEqual({ select: 'none', cursor: 'move' });
		await h.page.mouse.up();
		await h.page.mouse.move(300, 300);
		expect(await log(h)).toEqual([['started', true], ['move', 40, 20], ['move', -110, 190], ['end', 'pointerup', false]]);
		expect(await root(h)).toEqual({ select: '', cursor: '' });
		await done(h);
	});

	test('only the primary button starts one', async ({ h }) => {
		await setup(h);
		await h.page.mouse.move(210, 210);
		await h.page.mouse.down({ button: 'middle' });
		await h.page.mouse.move(250, 230);
		await h.page.mouse.up({ button: 'middle' });
		expect(await log(h)).toEqual([['started', false]]);
		expect(await root(h)).toEqual({ select: '', cursor: '' });
		await done(h);
	});

	test('pointercancel and a lost capture end it as cancelled, exactly once, and other pointers are ignored', async ({ h }) => {
		await setup(h);
		const fire = (type: string, id: number) => h.page.evaluate(([t, i]) => document.getElementById('dragbox')!.dispatchEvent(new PointerEvent(t as string, { pointerId: i as number, bubbles: true, clientX: 5, clientY: 5 })), [type, id] as const);
		const down = () => h.page.evaluate((id) => document.getElementById('dragbox')!.dispatchEvent(new PointerEvent('pointerdown', { pointerId: id, bubbles: true, button: 0, clientX: 0, clientY: 0 })), 77);
		await down(); // a pointer the browser does not know: capturing it throws, the drag still runs
		await fire('pointermove', 78); // someone else's pointer
		await fire('pointermove', 77);
		await fire('pointercancel', 78);
		await fire('pointercancel', 77);
		await fire('lostpointercapture', 77);
		await fire('pointermove', 77);
		await fire('pointerup', 77);
		expect(await log(h)).toEqual([['started', true], ['move', 5, 5], ['end', 'pointercancel', true]]);
		await down();
		await fire('lostpointercapture', 77);
		await fire('pointerup', 77);
		expect((await log(h)).slice(-2)).toEqual([['started', true], ['end', 'lostpointercapture', true]]);
		await done(h);
	});

	test('the threshold holds back the move, the capture and the styles until it is crossed', async ({ h }) => {
		await setup(h, '{ threshold: 10 }');
		await h.page.mouse.move(210, 210);
		await h.page.mouse.down();
		await h.page.mouse.move(214, 213);
		expect(await root(h)).toEqual({ select: '', cursor: '' });
		expect(await h.page.evaluate(() => document.getElementById('dragbox')!.hasPointerCapture(1))).toBe(false);
		await h.page.mouse.move(225, 210);
		expect(await root(h)).toEqual({ select: 'none', cursor: '' });
		expect(await h.page.evaluate(() => document.getElementById('dragbox')!.hasPointerCapture(1))).toBe(true);
		await h.page.mouse.up();
		expect(await log(h)).toEqual([['started', true], ['move', 15, 0], ['end', 'pointerup', false]]);
		await done(h);
	});

	test('a click that never crosses the threshold ends without moving', async ({ h }) => {
		await setup(h, '{ threshold: 10 }');
		await h.page.mouse.move(210, 210);
		await h.page.mouse.down();
		await h.page.mouse.move(212, 210);
		await h.page.mouse.up();
		expect(await log(h)).toEqual([['started', true], ['end', 'pointerup', false]]);
		await done(h);
	});

	test('dispose abandons the drag without calling end, restores the styles and the capture, and is safe to repeat', async ({ h }) => {
		await setup(h);
		await h.page.mouse.move(210, 210);
		await h.page.mouse.down();
		await h.page.mouse.move(230, 210);
		await h.page.evaluate(() => { (window as any).__dispose(); (window as any).__dispose(); });
		expect(await root(h)).toEqual({ select: '', cursor: '' });
		expect(await h.page.evaluate(() => document.getElementById('dragbox')!.hasPointerCapture(1))).toBe(false);
		await h.page.mouse.move(260, 210);
		await h.page.mouse.up();
		expect(await log(h)).toEqual([['started', true], ['move', 20, 0]]);
		await h.page.evaluate(() => (window as any).__dispose()); // after the drag is over
		await done(h);
	});

	test('a dispose after the gesture ended does nothing', async ({ h }) => {
		await setup(h);
		await h.page.mouse.move(210, 210);
		await h.page.mouse.down();
		await h.page.mouse.up();
		await h.page.evaluate(() => (window as any).__dispose());
		expect(await log(h)).toEqual([['started', true], ['end', 'pointerup', false]]);
		await done(h);
	});

	test('two drags at once share the lock: the last to finish restores what the page had set', async ({ h }) => {
		await setup(h);
		await h.page.evaluate(() => { document.documentElement.style.cursor = 'help'; document.documentElement.style.userSelect = 'text'; });
		const down = (id: number) => h.page.evaluate((i) => document.getElementById('dragbox')!.dispatchEvent(new PointerEvent('pointerdown', { pointerId: i, bubbles: true, button: 0 })), id);
		const up = (id: number) => h.page.evaluate((i) => document.getElementById('dragbox')!.dispatchEvent(new PointerEvent('pointerup', { pointerId: i, bubbles: true })), id);
		await down(11);
		await down(12);
		expect(await root(h)).toEqual({ select: 'none', cursor: 'help' });
		await up(11);
		expect(await root(h)).toEqual({ select: 'none', cursor: 'help' });
		await up(12);
		expect(await root(h)).toEqual({ select: 'text', cursor: 'help' });
		await done(h);
	});

	test('called outside an event (no current target) it still tracks and ends the pointer', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { startDrag } = (window as any).__h.lib.drag;
			const calls: unknown[] = [];
			const stop = startDrag(new PointerEvent('pointerdown', { pointerId: 9, button: 0 }), { move: () => calls.push('move'), end: () => calls.push('end') });
			window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 9 }));
			window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9 }));
			const again = startDrag(new PointerEvent('pointerdown', { pointerId: 9, button: 0 }), { move: () => {} });
			again();
			return { calls, stop: typeof stop, style: document.documentElement.style.userSelect };
		});
		expect(r).toEqual({ calls: ['move', 'end'], stop: 'function', style: '' });
	});
});
