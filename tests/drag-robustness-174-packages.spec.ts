import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import type { Harness } from './fixtures';

// ───────────────────────────── #174 phase 2: the package drags (Graph, Histogram, DensityChart, DiffView) end, cancel and clean up like the core ones

type Pt = { x: number; y: number };
type Rig = {
	name: string;
	mount: (h: Harness) => Promise<void>;
	/** Where the press lands, and the two successive pointer positions (the second is well outside the handle). */
	points: (h: Harness) => Promise<{ from: Pt; m1: Pt; m2: Pt }>;
	/** Everything observable about the drag (live and committed). */
	state: (h: Harness) => Promise<string>;
	/** A cancelled or interrupted drag puts everything back (the drag only commits on release). */
	revert?: boolean;
};

const centre = async (l: Locator): Promise<Pt> => { const b = (await l.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const off = (p: Pt, dx: number, dy: number): Pt => ({ x: p.x + dx, y: p.y + dy });

const GRAPH = { edgeType: 'bezier', direction: 'LR', minimap: false, minimapPosition: 'bottom-right', connectable: true, editable: true, nodeTypes: false, node: false, body: false, edgeLabel: false, ports: false, animated: false };
const viewport = async (h: Harness) => String(await h.stage.locator('.viewport').getAttribute('style'));
const node = (h: Harness, label: string) => h.stage.getByRole('group', { name: label, exact: true });
const nodePos = async (h: Harness, label: string) => { const b = (await node(h, label).boundingBox())!; return `${Math.round(b.x)},${Math.round(b.y)}`; };
/** A point of the graph's empty background. */
async function emptySpot(h: Harness): Promise<Pt> {
	const b = (await h.stage.locator('.trg').boundingBox())!;
	return { x: b.x + 30, y: b.y + b.height - 30 };
}

const D = { points: 30000, typed: true, groups: 0, axisLabels: false, title: false };
const text = (n: number, every: number, suffix: string) => Array.from({ length: n }, (_, i) => `line ${i}${i % every === 0 ? suffix : ''}`).join('\n') + '\n';

const rigs: Rig[] = [
	{
		name: 'Graph pan',
		mount: (h) => h.mount('Graph', GRAPH),
		points: async (h) => { const from = await emptySpot(h); return { from, m1: off(from, 60, -20), m2: off(from, 160, -50) }; },
		state: viewport
	},
	{
		name: 'Graph node drag',
		mount: (h) => h.mount('Graph', GRAPH),
		points: async (h) => { const from = await centre(node(h, 'Alpha')); return { from, m1: off(from, 40, 60), m2: off(from, 90, 140) }; },
		state: (h) => nodePos(h, 'Alpha'),
		revert: true
	},
	{
		name: 'Graph connect',
		mount: (h) => h.mount('Graph', GRAPH),
		points: async (h) => {
			const from = await centre(node(h, 'Alpha').locator('.port[data-connectable="true"]'));
			return { from, m1: off(from, 40, 90), m2: await centre(node(h, 'Delta').locator('.port[data-port-in]')) };
		},
		state: async (h) => `${await h.stage.locator('g.edge').count()}|${(await h.stage.locator('path.line.temp').getAttribute('d', { timeout: 100 }).catch(() => null)) ?? ''}`,
		revert: true
	},
	{
		name: 'Graph minimap',
		mount: (h) => h.mount('Graph', { ...GRAPH, minimap: true }),
		points: async (h) => { const from = await centre(h.stage.locator('.minimap svg')); return { from, m1: off(from, -40, -20), m2: off(from, 200, 100) }; },
		state: viewport
	},
	{
		name: 'Histogram brush',
		mount: (h) => h.mount('Histogram', { bins: 'auto', domain: false, data: 'many', title: false, range: false }),
		points: async (h) => { const b = (await h.stage.locator('rect.hit').boundingBox())!; const from = { x: b.x + b.width * 0.3, y: b.y + 40 }; return { from, m1: off(from, 80, 0), m2: off(from, 200, 300) }; },
		state: async (h) => `${(await h.stage.locator('rect.brush').getAttribute('width', { timeout: 100 }).catch(() => null)) ?? ''}|${JSON.stringify(await h.val('range'))}`,
		revert: true
	},
	{
		name: 'DensityChart pan',
		mount: async (h) => {
			await h.mount('DensityChart', D);
			const b = (await h.stage.locator('.dc').boundingBox())!;
			await h.page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
			await expect(h.stage.getByRole('button', { name: 'Reset view' })).toBeEnabled();
			await h.page.mouse.move(2, 2);
		},
		points: async (h) => { const from = await centre(h.stage.locator('.dc')); return { from, m1: off(from, 60, 20), m2: off(from, 140, 50) }; },
		state: async (h) => (await h.stage.locator('.sr').textContent()) ?? ''
	},
	{
		name: 'DiffView overview ruler',
		mount: async (h) => {
			await h.mount('DiffView', { source: 'text', layout: 'unified', granularity: 'word', collapse: false, language: 'none', toolbar: true }, { props: { highlight: false, old: text(3000, 100, ''), new: text(3000, 100, ' changed') } });
			await expect(h.stage.getByTestId('overview')).toBeVisible();
		},
		points: async (h) => { const b = (await h.stage.getByTestId('overview').boundingBox())!; const from = { x: b.x + 5, y: b.y + b.height * 0.2 }; return { from, m1: off(from, 0, b.height * 0.3), m2: off(from, 80, b.height * 0.6) }; },
		state: async (h) => String(Math.round(await h.stage.locator('.scroll').evaluate((el) => el.scrollTop)))
	}
];

// ── drag plumbing
async function press(h: Harness, rig: Rig, o: { button?: 'left' | 'right' } = {}) {
	const p = await rig.points(h);
	await h.page.mouse.move(p.from.x, p.from.y);
	await h.page.mouse.down({ button: o.button ?? 'left' });
	return p;
}
const go = (h: Harness, p: Pt) => h.page.mouse.move(p.x, p.y, { steps: 6 });
const root = (h: Harness) => h.page.evaluate(() => ({ select: document.documentElement.style.userSelect, cursor: document.documentElement.style.cursor }));
const loseCapture = (h: Harness) => h.page.evaluate(() => {
	const el = [...document.querySelectorAll('*')].find((e) => e.hasPointerCapture(1));
	el?.releasePointerCapture(1);
	return !!el;
});
const cancel = (h: Harness) => h.page.evaluate(() => {
	const el = [...document.querySelectorAll('*')].find((e) => e.hasPointerCapture(1)) ?? document.body;
	el.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', bubbles: true }));
});

for (const rig of rigs)
	test.describe(`drag robustness: ${rig.name}`, () => {
		test('a drag follows the pointer out of the handle, locks selection and cursor, and stops exactly on release', async ({ h }) => {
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
			await go(h, p.from);
			await go(h, p.m1);
			expect(await rig.state(h), 'nothing moves once released').toBe(s3);
		});

		test('a pointercancel ends the drag: later moves and the release change nothing', async ({ h }) => {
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

		test('a lost pointer capture ends the drag: later moves and the release change nothing', async ({ h }) => {
			await rig.mount(h);
			const s0 = await rig.state(h);
			const p = await press(h, rig);
			await go(h, p.m1);
			const s1 = await rig.state(h);
			expect(s1).not.toBe(s0);
			expect(await loseCapture(h), 'the drag holds the pointer capture').toBe(true);
			await h.page.mouse.move(p.m1.x + 1, p.m1.y + 3); // still over the handle: a drag that kept running would follow this
			expect(await root(h)).toEqual({ select: '', cursor: '' });
			const after = await rig.state(h);
			expect(after).toBe(rig.revert ? s0 : s1);
			await go(h, p.m2);
			expect(await rig.state(h)).toBe(after);
			await h.page.mouse.up();
			expect(await rig.state(h)).toBe(after);
		});

		test('a right-button press starts nothing', async ({ h }) => {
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

		test('a drag across the surrounding text selects none of it', async ({ h }) => {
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

		test('unmounting mid-drag leaves no document or window listeners and no styles behind', async ({ h }) => {
			await installSpy(h);
			try {
				await rig.mount(h);
				await rig.state(h); // Playwright's own page listeners appear on the first locator evaluation: let them in before the mark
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

/** Records the listeners added to (and not yet removed from) window, document, <html> and <body>. */
async function installSpy(h: Harness) {
	await h.page.evaluate(() => {
		const proto = EventTarget.prototype as any;
		const add = proto.addEventListener, rem = proto.removeEventListener;
		const global = (t: unknown) => t === window || t === document || t === document.documentElement || t === document.body;
		const cap = (o: unknown) => (typeof o === 'boolean' ? o : !!(o as any)?.capture);
		let live: { t: unknown; type: string; fn: unknown; c: boolean }[] = [];
		let base: typeof live = [];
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

// ───────────────────────────── touch and pen (CDP) on the Graph pan and node drag
for (const rig of rigs.filter((r) => ['Graph pan', 'Graph node drag'].includes(r.name)))
	test.describe(`touch and pen: ${rig.name}`, () => {
		test('a touch drag follows the finger, ends on touchend, and a touchcancel ends it without a release', async ({ h }) => {
			await rig.mount(h);
			const s0 = await rig.state(h);
			const { from: c, m1, m2 } = await rig.points(h);
			const cdp = await h.page.context().newCDPSession(h.page);
			const t = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', p?: Pt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1 }] : [] });
			await t('touchStart', c);
			await t('touchMove', m1);
			await expect.poll(() => rig.state(h)).not.toBe(s0);
			const s1 = await rig.state(h);
			expect((await root(h)).select).toBe('none');
			await t('touchMove', m2);
			await expect.poll(() => rig.state(h)).not.toBe(s1);
			await t('touchEnd');
			await expect.poll(() => root(h)).toEqual({ select: '', cursor: '' });
			const s2 = await rig.state(h);
			// the first drag really moved what it dragged (a touch drag survives the implicit capture, #216), so a node is now somewhere else
			await t('touchStart', rig.revert ? (await rig.points(h)).from : c);
			await t('touchMove', rig.revert ? m1 : m2);
			await expect.poll(() => rig.state(h)).not.toBe(s2);
			const s3 = await rig.state(h);
			await t('touchCancel');
			await expect.poll(() => root(h)).toEqual({ select: '', cursor: '' });
			await h.page.mouse.move(m2.x, m2.y, { steps: 3 }); // a mouse that wanders over the page is not the cancelled touch
			expect(await rig.state(h)).toBe(rig.revert ? s2 : s3);
			await cdp.detach();
		});

		test('a pen drag moves and stops on release; a pen barrel press starts nothing', async ({ h }) => {
			await rig.mount(h);
			const s0 = await rig.state(h);
			const { from: c, m1, m2 } = await rig.points(h);
			const cdp = await h.page.context().newCDPSession(h.page);
			const pen = (type: 'mouseMoved' | 'mousePressed' | 'mouseReleased', p: Pt, o: Record<string, unknown> = {}) => cdp.send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, pointerType: 'pen', ...o });
			await pen('mouseMoved', c);
			await pen('mousePressed', c, { button: 'right', clickCount: 1, buttons: 2 });
			await pen('mouseMoved', m1, { buttons: 2 });
			expect(await rig.state(h)).toBe(s0);
			await pen('mouseReleased', m1, { button: 'right', clickCount: 1 });
			await pen('mouseMoved', c);
			await pen('mousePressed', c, { button: 'left', clickCount: 1, buttons: 1 });
			await pen('mouseMoved', m1, { buttons: 1 });
			const s1 = await rig.state(h);
			expect(s1).not.toBe(s0);
			await pen('mouseMoved', m2, { buttons: 1 });
			expect(await rig.state(h)).not.toBe(s1);
			await pen('mouseReleased', m2, { button: 'left', clickCount: 1 });
			await expect.poll(() => root(h)).toEqual({ select: '', cursor: '' });
			const s2 = await rig.state(h);
			await pen('mouseMoved', c);
			expect(await rig.state(h)).toBe(s2);
			await cdp.detach();
		});
	});

// ───────────────────────────── behaviour the helper must keep
test.describe('drag robustness: package details', () => {
	test('Graph: a plain click on a node still selects it and moves nothing', async ({ h }) => {
		await h.mount('Graph', GRAPH);
		const before = await nodePos(h, 'Alpha');
		await node(h, 'Alpha').click();
		expect(await h.val('selected')).toEqual(['a']);
		expect(await nodePos(h, 'Alpha')).toBe(before);
		expect(await root(h)).toEqual({ select: '', cursor: '' });
	});

	test('Graph: a node drag commits the new position, and the next click is an ordinary one', async ({ h }) => {
		await h.mount('Graph', GRAPH);
		const before = await nodePos(h, 'Alpha');
		const c = await centre(node(h, 'Alpha'));
		await h.page.mouse.move(c.x, c.y);
		await h.page.mouse.down();
		await h.page.mouse.move(c.x + 50, c.y + 70, { steps: 5 });
		await h.page.mouse.up();
		expect(await nodePos(h, 'Alpha')).not.toBe(before);
		await h.page.waitForTimeout(30);
		await node(h, 'Bravo').click();
		expect(await h.val('selected')).toEqual(['b']);
	});

	test('Graph: a static graph starts no drag', async ({ h }) => {
		await h.mount('Graph', GRAPH, { props: { interactive: false } });
		const before = await viewport(h);
		const p = await emptySpot(h);
		await h.page.mouse.move(p.x, p.y);
		await h.page.mouse.down();
		await h.page.mouse.move(p.x + 80, p.y - 30, { steps: 4 });
		expect(await root(h)).toEqual({ select: '', cursor: '' });
		await h.page.mouse.up();
		expect(await viewport(h)).toBe(before);
	});

	test('Histogram: a click without travel clears the brush, and a second pointer does not start a second brush', async ({ h }) => {
		await h.mount('Histogram', { bins: 'auto', domain: false, data: 'many', title: false, range: true });
		const b = (await h.stage.locator('rect.hit').boundingBox())!;
		await h.page.mouse.click(b.x + b.width * 0.8, b.y + 30);
		expect(await h.val('range')).toBeNull();
		await h.page.mouse.move(b.x + b.width * 0.3, b.y + 30);
		await h.page.mouse.down();
		await h.page.mouse.move(b.x + b.width * 0.5, b.y + 30, { steps: 3 });
		await h.page.evaluate(() => document.querySelector('rect.hit')!.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 2, button: 0, bubbles: true, clientX: 100, clientY: 100 })));
		await h.page.mouse.up();
		const r = await h.val('range');
		expect(Array.isArray(r) && r[0] < r[1]).toBe(true);
	});
});
