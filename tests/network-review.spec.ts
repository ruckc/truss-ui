import { test, expect, type Harness } from './fixtures';
import { mountApp, client, changes, doc, ent, type Pt } from './network-helpers';

/**
 * #447 review: regressions for the fixes after the first review of @ruckc/truss-network. Each test failed before its fix. The small chart:
 * boxes a (0,0), b (300,0), c (300,200), each 120×60; a locked circle d (0,200); a theme line at y 400; links ab and bc; view at (-50,-50).
 */

const app = (h: Harness) => h.stage.locator('[role="application"]');
const call = (h: Harness, m: string, ...a: unknown[]) => h.page.evaluate(([mm, aa]) => (window as any).__h.call(mm, ...(aa as unknown[])), [m, a] as const);
const live = (h: Harness) => h.stage.locator('[aria-live="polite"]');
const active = async (h: Harness) => {
	const id = await app(h).getAttribute('aria-activedescendant');
	return id ? (await h.stage.locator(`[id="${id}"]`).innerText()).split('\n')[0] : null;
};

async function hold(h: Harness, from: Pt, to: Pt) {
	const a = await client(h, from);
	const b = await client(h, to);
	await h.page.mouse.move(a.x, a.y);
	await h.page.mouse.down();
	for (let i = 1; i <= 4; i++) await h.page.mouse.move(a.x + ((b.x - a.x) * i) / 4, a.y + ((b.y - a.y) * i) / 4);
}
/**
 * Pointer gestures fired inside the page in one go (a press, four moves, then a release, or an Escape and a release when `escape`), so a
 * sequence fits in the 600 ms an unanswered move stays shown, however slow the machine.
 */
async function quick(h: Harness, gestures: { from: Pt; to: Pt; escape?: boolean }[]) {
	await h.page.evaluate((gs) => {
		const w = window as any;
		const canvas = document.querySelector('[role="application"] canvas') as HTMLCanvasElement;
		for (const g of gs) {
			const a = w.__h.call('toClient', g.from);
			const b = w.__h.call('toClient', g.to);
			const fire = (type: string, p: { x: number; y: number }) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 9, isPrimary: true, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: p.x, clientY: p.y }));
			fire('pointerdown', a);
			for (let i = 1; i <= 4; i++) fire('pointermove', { x: a.x + ((b.x - a.x) * i) / 4, y: a.y + ((b.y - a.y) * i) / 4 });
			if (g.escape) canvas.closest('[role="application"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
			fire('pointerup', b);
		}
	}, gestures);
}
async function drag(h: Harness, from: Pt, to: Pt) {
	await hold(h, from, to);
	await h.page.mouse.up();
}
/** Every `begin` has a matching `end` or `cancel`, and nothing follows the close. */
function closed(cs: { phase: string; gesture?: string }[]) {
	const open = new Set<string>();
	for (const c of cs) {
		if (c.phase === 'begin') open.add(c.gesture!);
		else if (c.phase === 'end' || c.phase === 'cancel') {
			expect(open.has(c.gesture!), `${c.phase} of an unopened gesture`).toBe(true);
			open.delete(c.gesture!);
		} else if (c.phase === 'update') expect(open.has(c.gesture!), 'update after the gesture closed').toBe(true);
	}
	return open.size === 0;
}

test.describe('blocker: self-loops', () => {
	test('a self-loop can be changed and removed (the adjacency is not deleted twice), and the list follows', async ({ h }) => {
		await mountApp(h, {}, { links: [{ id: 'ab', from: 'a', to: 'b' }, { id: 'loop', from: 'a', to: 'a', label: 'self' }] });
		await expect(h.stage.locator('ul.sr-only')).toContainText('Alpha to Alpha: self');
		await h.set('remote', [{ op: 'set', id: 'loop', type: 'link', patch: { label: 'again' } }]);
		await expect(h.stage.locator('ul.sr-only')).toContainText('Alpha to Alpha: again');
		await h.set('remote', [{ op: 'remove', id: 'loop', type: 'link' }]);
		await expect(h.stage.locator('ul.sr-only')).not.toContainText('Alpha to Alpha');
		// the rest of the chart still works: its other link is still drawn and hit
		await drag(h, { x: 60, y: 30 }, { x: 60, y: 90 });
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'move', id: 'a', x: 0, y: 60 }]);
		await h.set('remote', [{ op: 'remove', id: 'a', type: 'entity' }, { op: 'remove', id: 'ab', type: 'link' }]);
		await expect(h.stage.locator('ul.sr-only > li')).toHaveCount(4);
	});

	test('a document the scene cannot reconcile is rebuilt from scratch instead of being left half updated', async ({ h }) => {
		await mountApp(h);
		// an entity whose label throws the first time it is read: reconciling fails half way, the rebuild then reads it again
		await h.page.evaluate(() => {
			const w = window as any;
			let once = true;
			const odd = { id: 'odd', kind: 'box', x: 600, y: 0, width: 80, height: 40 };
			Object.defineProperty(odd, 'label', { enumerable: true, get: () => { if (once) { once = false; throw new Error('flaky getter'); } return 'Odd'; } });
			const ents = w.__h.state().vals.entities.filter((e: { id: string }) => e.id !== 'b');
			w.__h.set('entities', [...ents, odd]);
		});
		await expect(h.stage.locator('ul.sr-only')).toContainText('Odd');
		await expect(h.stage.locator('ul.sr-only')).not.toContainText('Bravo');
		await press(h, { x: 640, y: 20 });
		expect(await h.val('selection')).toEqual(['odd']);
	});
});

/** How many canvas pixels around a chart point differ from the chart's background (sampled far from everything). */
async function inkAt(h: Harness, p: Pt, r = 3) {
	const c = await client(h, p);
	const bg = await client(h, { x: 700, y: 330 });
	return h.stage.locator('canvas').evaluate((el: HTMLCanvasElement, [pt, ref, rr]) => {
		const b = el.getBoundingClientRect();
		const k = el.width / b.width;
		const ctx = el.getContext('2d')!;
		const base = ctx.getImageData(Math.round((ref.x - b.left) * k), Math.round((ref.y - b.top) * k), 1, 1).data;
		const d = ctx.getImageData(Math.round((pt.x - b.left - rr) * k), Math.round((pt.y - b.top - rr) * k), Math.round(2 * rr * k), Math.round(2 * rr * k)).data;
		let n = 0;
		for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - base[0]) + Math.abs(d[i + 1] - base[1]) + Math.abs(d[i + 2] - base[2]) + Math.abs(d[i + 3] - base[3]) > 30) n++;
		return n;
	}, [c, bg, r] as const);
}

async function press(h: Harness, p: Pt) {
	const c = await client(h, p);
	await h.page.mouse.click(c.x, c.y);
}

test.describe('gesture leaks', () => {
	test('unmounting mid-drag cancels it with the begin values', async ({ h }) => {
		await mountApp(h);
		await hold(h, { x: 60, y: 30 }, { x: 160, y: 80 });
		// unmount, and read what the component reported before the harness resets its record (clear does both)
		// (the harness clear unmounts, empties the stage, then resets the record: read the record as the stage is emptied, right after the unmount)
		const cs = (await h.page.evaluate(() => {
			const w = window as any;
			let seen: unknown[] = [];
			const orig = Element.prototype.replaceChildren;
			Element.prototype.replaceChildren = function (this: Element, ...a: (string | Node)[]) {
				Element.prototype.replaceChildren = orig;
				seen = w.__h.state().events.filter((e: { name: string }) => e.name === 'change').map((e: { args: unknown[] }) => e.args[0]);
				return orig.apply(this, a);
			};
			w.__h.clear();
			return seen;
		})) as Awaited<ReturnType<typeof changes>>;
		await h.page.mouse.up();
		expect(cs.at(-1)).toMatchObject({ phase: 'cancel', ops: [{ op: 'move', id: 'a', x: 0, y: 0 }], action: 'move' });
		expect(closed(cs)).toBe(true);
	});

	test('turning read-only mid-gesture cancels it; moving on and releasing reports nothing more', async ({ h }) => {
		for (const [what, from, to, pre] of [
			['drag', { x: 60, y: 30 }, { x: 160, y: 80 }, null],
			['resize', { x: 120, y: 60 }, { x: 160, y: 90 }, ['a']],
			['bend', { x: 210, y: 30 }, { x: 210, y: 120 }, ['ab']],
			['link', { x: 60, y: 30 }, { x: 360, y: 230 }, 'link']
		] as const) {
			await mountApp(h, {}, { readonly: false });
			if (pre === 'link') await h.set('mode', 'link');
			else if (pre) await h.set('selection', pre);
			await hold(h, from, to);
			await h.set('readonly', true);
			const n = (await changes(h)).length;
			const c = await client(h, { x: to.x + 40, y: to.y + 20 });
			await h.page.mouse.move(c.x, c.y);
			await h.page.mouse.up();
			const cs = await changes(h);
			expect(cs.length, what).toBe(n);
			expect(cs.at(-1)!.phase, what).toBe('cancel');
			expect(closed(cs), what).toBe(true);
		}
		// the begin values came back: the drag's cancel moved nothing for good
		expect(await ent(h, 'a')).toMatchObject({ x: 0, y: 0 });
	});

	test('a keyboard link and a pointer drag open at once: Escape closes both', async ({ h }) => {
		await mountApp(h);
		await call(h, 'focusItem', 'c');
		await h.page.keyboard.press('l');
		await hold(h, { x: 60, y: 30 }, { x: 120, y: 60 });
		await h.page.keyboard.press('Escape');
		await h.page.mouse.up();
		const cs = await changes(h);
		expect(cs.filter((c) => c.phase === 'begin').map((c) => c.action).sort()).toEqual(['add-link', 'move']);
		expect(cs.filter((c) => c.phase === 'cancel').map((c) => c.action).sort()).toEqual(['add-link', 'move']);
		expect(closed(cs)).toBe(true);
	});
});

test.describe('time axis contract', () => {
	test('with a time axis an event drags vertically only (no x in its moves), has no resize handles, and no op touches a time', async ({ h }) => {
		// one unit a minute, the origin set so the event e1 (09:30 on 14 March 2026) is placed at x 620, where the fixture draws it
		const origin = Date.UTC(2026, 2, 14, 9, 30) - 620 * 60_000;
		await mountApp(h, { sample: 'kinds' }, { viewport: { x: 550, y: 350, zoom: 1 }, timeAxis: { mode: 'proportional', origin, scale: 1 / 60_000, ruler: false } });
		await drag(h, { x: 700, y: 440 }, { x: 760, y: 480 });
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'move', id: 'e1', y: 440 }]);
		// the event is selected, yet shows no handles: its bottom-right corner drags the event, not its size
		await drag(h, { x: 819, y: 523 }, { x: 840, y: 540 });
		const last = (await changes(h)).at(-1)!;
		expect(last.action).toBe('move');
		expect(last.ops).toEqual([{ op: 'move', id: 'e1', y: 457 }]);
		// a nudge sideways does nothing to it
		const n = (await changes(h)).length;
		await h.page.keyboard.press('Control+ArrowLeft');
		expect(await changes(h)).toHaveLength(n);
		await h.page.keyboard.press('Control+ArrowDown');
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'move', id: 'e1', y: 458 }]);
		for (const c of await changes(h)) for (const op of c.ops) expect(JSON.stringify(op)).not.toMatch(/"(start|end|t)":/);
		// without the axis, the same event moves freely
		await h.set('timeAxis', null);
		await drag(h, { x: 700, y: 480 }, { x: 760, y: 500 });
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'move', id: 'e1', x: 680, y: 478 }]);
	});

	test('timeEditable without a time axis has no effect and says so once; with an axis, a level sideways drag sets the time', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' }, { viewport: { x: -50, y: 350, zoom: 1 }, timeEditable: true, timeAxis: null });
		expect(h.warnings.join('\n')).toContain('`timeEditable` needs a `timeAxis`');
		h.warnings.length = 0;
		// no axis: the event moves like any item, and no op touches a time
		await drag(h, { x: 700, y: 440 }, { x: 760, y: 440 });
		let cs = await changes(h);
		expect(cs.at(-1)!.ops).toEqual([{ op: 'move', id: 'e1', x: 680, y: 400 }]);
		for (const c of cs) for (const op of c.ops) expect(JSON.stringify(op)).not.toMatch(/"(start|end|t)":/);
		// an ordered axis: e1 at x 0, e2 at x 120 (pressed along its top, above the text t1); half way between them is half way between their times, and the move keeps y alone
		await h.set('timeAxis', { mode: 'ordered', ruler: false });
		await h.settle(30);
		await drag(h, { x: 100, y: 406 }, { x: 160, y: 406 });
		cs = await changes(h);
		const e1 = Date.UTC(2026, 2, 14, 9, 30);
		const e2 = Date.UTC(2026, 2, 15);
		expect(cs.at(-1)!.ops).toEqual([{ op: 'move', id: 'e1', y: 400 }, { op: 'set', id: 'e1', type: 'entity', patch: { start: e1 + (e2 - e1) / 2 } }]);
		expect(h.warnings).toEqual([]);
	});
});

test.describe('stale positions', () => {
	test('a second drag before the echo starts from what is shown, not from the document', async ({ h }) => {
		await mountApp(h, { apply: 'none' });
		// drag a by 100; while it is still shown at 100 (the app has not answered), grab it there and drag 50 more; then 20 more, and a drag
		// cancelled with Escape, whose cancel restores the shown position
		await quick(h, [
			{ from: { x: 60, y: 30 }, to: { x: 160, y: 30 } },
			{ from: { x: 160, y: 30 }, to: { x: 210, y: 30 } },
			{ from: { x: 210, y: 30 }, to: { x: 230, y: 30 } },
			{ from: { x: 230, y: 30 }, to: { x: 260, y: 30 }, escape: true }
		]);
		const ends = (await changes(h)).filter((c) => c.phase === 'end' || c.phase === 'cancel');
		expect(ends.map((c) => [c.phase, c.ops])).toEqual([
			['end', [{ op: 'move', id: 'a', x: 100, y: 0 }]],
			['end', [{ op: 'move', id: 'a', x: 150, y: 0 }]],
			['end', [{ op: 'move', id: 'a', x: 170, y: 0 }]],
			['cancel', [{ op: 'move', id: 'a', x: 170, y: 0 }]]
		]);
	});

	test('a document arriving mid-drag does not take the dragged item back (its override stays)', async ({ h }) => {
		await mountApp(h, { apply: 'none' });
		await drag(h, { x: 60, y: 30 }, { x: 160, y: 30 });
		await hold(h, { x: 160, y: 30 }, { x: 260, y: 30 });
		expect(await inkAt(h, { x: 260, y: 0 })).toBeGreaterThan(0);
		await h.set('remote', [{ op: 'set', id: 'c', type: 'entity', patch: { label: 'Changed' } }]);
		await h.settle(100);
		// without moving the pointer: the box is still drawn where it is dragged (its top edge), not back where the document has it
		expect(await inkAt(h, { x: 260, y: 0 })).toBeGreaterThan(0);
		expect(await inkAt(h, { x: 160, y: 0 })).toBe(0);
		await h.page.mouse.up();
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'move', id: 'a', x: 200, y: 0 }]);
		// and until its own settle window ends, it is still where it was dropped
		await press(h, { x: 250, y: 30 });
		expect(await h.val('selection')).toEqual(['a']);
	});
});

test.describe('minor', () => {
	test('a cancelled resize restores exactly the begin values: null for a size the item left to the default', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' }, { viewport: { x: 0, y: 0, zoom: 1 } }, 700);
		await h.set('selection', ['p3']);
		await h.settle(30);
		// p3 has size 40; p1 has none (48 by default)
		await h.set('selection', ['p1']);
		await hold(h, { x: 88, y: 108 }, { x: 108, y: 118 });
		await h.page.keyboard.press('Escape');
		await h.page.mouse.up();
		expect((await changes(h)).at(-1)).toMatchObject({ phase: 'cancel', ops: [{ op: 'set', id: 'p1', type: 'entity', patch: { size: null } }] });
		expect('size' in (await ent(h, 'p1'))).toBe(false);
	});

	test('a link whose end goes away stays selected; only removed items leave the selection', async ({ h }) => {
		await mountApp(h);
		await h.set('selection', ['bc', 'a']);
		await h.set('remote', [{ op: 'remove', id: 'c', type: 'entity' }]);
		await h.settle(30);
		expect(await h.val('selection')).toEqual(['bc', 'a']);
		await h.set('remote', [{ op: 'remove', id: 'bc', type: 'link' }]);
		await h.settle(30);
		expect(await h.val('selection')).toEqual(['a']);
	});

	test('a selection said meanwhile does not cancel a pending announcement of other users\' changes', async ({ h }) => {
		await mountApp(h);
		await h.set('remote', [{ op: 'set', id: 'c', type: 'entity', patch: { label: 'C1' } }]);
		await expect(live(h)).toHaveText('0 added, 1 changed, 0 removed');
		// within the throttle window: queued
		await h.set('remote', [{ op: 'remove', id: 'bc', type: 'link' }]);
		await press(h, { x: 60, y: 30 });
		await expect(live(h)).toHaveText('1 selected');
		await expect(live(h)).toHaveText('0 added, 0 changed, 1 removed', { timeout: 4000 });
	});

	test('keyboard: Tab goes through the focused entity\'s links (select, F2, Delete, Enter); Enter on a theme line reports a theme line', async ({ h }) => {
		await mountApp(h, { reid: false });
		await call(h, 'focusItem', 'b');
		await h.page.keyboard.press('Tab');
		expect(await active(h)).toBe('Alpha to Bravo: ab');
		await h.page.keyboard.press('Tab');
		expect(await active(h)).toBe('Bravo to Charlie');
		await h.page.keyboard.press('Shift+Tab');
		expect(await active(h)).toBe('Alpha to Bravo: ab');
		await h.page.keyboard.press('Enter');
		expect((await h.events('activate')).at(-1)!.args[0]).toEqual({ type: 'link', id: 'ab', segment: 0 });
		await h.page.keyboard.press('F2');
		const input = h.stage.getByRole('textbox', { name: 'Label' });
		await input.fill('knows');
		await input.press('Enter');
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'set', id: 'ab', type: 'link', patch: { label: 'knows' } }]);
		await h.page.keyboard.press('Space');
		expect(await h.val('selection')).toEqual(['ab']);
		await h.page.keyboard.press('Delete');
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'remove', id: 'ab', type: 'link' }]);
		// back on the entity, then past the last link Tab is not the chart's (focus moves on out)
		await call(h, 'focusItem', 'b');
		await h.page.keyboard.press('Tab');
		expect(await active(h)).toBe('Bravo to Charlie');
		const kept = await app(h).evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })));
		expect(kept).toBe(true);
		const back = await app(h).evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })));
		expect(back).toBe(false);
		// L does not start from a link
		await h.page.keyboard.press('Tab');
		expect(await active(h)).toBe('Bravo to Charlie');
		await h.page.keyboard.press('l');
		expect((await changes(h)).filter((c) => c.phase === 'begin')).toEqual([]);
		// Enter on a theme line: the same target a double-click reports
		await call(h, 'focusItem', 'line');
		await h.page.keyboard.press('Enter');
		expect((await h.events('activate')).at(-1)!.args[0]).toMatchObject({ type: 'themeline', id: 'line', at: { x: expect.any(Number) } });
		// a focused link's context menu opens at its middle
		await call(h, 'focusItem', 'b');
		await h.page.keyboard.press('Tab');
		await h.page.keyboard.press('Shift+F10');
		expect(((await h.events('contextmenu')).at(-1)!.args[0] as any).target).toMatchObject({ type: 'link', id: 'bc' });
		// the focused link goes away: focus is dropped
		await h.set('remote', [{ op: 'remove', id: 'bc', type: 'link' }]);
		await h.settle(30);
		expect(await app(h).getAttribute('aria-activedescendant')).toBeNull();
	});

	test('the hidden list of a hub with thousands of links lists every link under the hub (timing: linksByEnd in network-lib)', async ({ h }) => {
		const n = 6000;
		await h.page.evaluate((count) => {
			const w = window as any;
			const entities = [{ id: 'hub', kind: 'circle', x: 0, y: 0, size: 60, label: 'Hub' }, ...Array.from({ length: count }, (_, i) => ({ id: `s${i}`, kind: 'box', x: (i % 80) * 150, y: 200 + Math.floor(i / 80) * 90, width: 100, height: 40, label: `S${i}` }))];
			const links = Array.from({ length: count }, (_, i) => ({ id: `l${i}`, from: 'hub', to: `s${i}` }));
			return w.__h.mount('Network', { sample: 'small' }, { props: { entities, links } });
		}, n);
		await expect(h.stage.locator('ul.sr-only > li').first().locator('li')).toHaveCount(n, { timeout: 30_000 });
		await expect(h.stage.locator('ul.sr-only > li').nth(1).locator('li')).toHaveCount(1);
	});
});

test.describe('analystcraft findings (985a3876 in a Yjs app)', () => {
	test('no frame is ever blank while the container width animates (a drawer sliding in beside the chart)', async ({ h }) => {
		await mountApp(h);
		await h.settle(50);
		const r = await h.page.evaluate(async () => {
			const canvas = document.querySelector('[role="application"] canvas') as HTMLCanvasElement;
			const stage = canvas.closest('[role="application"]')!.parentElement!;
			const probe = document.createElement('canvas');
			const pctx = probe.getContext('2d', { willReadFrequently: true })!;
			/** Painted pixels of the chart canvas, on a coarse grid (a copy scaled down, so each sample is cheap). */
			const painted = () => {
				probe.width = 90;
				probe.height = 60;
				pctx.clearRect(0, 0, 90, 60);
				pctx.drawImage(canvas, 0, 0, 90, 60);
				const d = pctx.getImageData(0, 0, 90, 60).data;
				let n = 0;
				for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
				return n;
			};
			const widths: number[] = [];
			const samples: number[] = [];
			const anim = stage.animate([{ width: '900px' }, { width: '560px' }], { duration: 800, easing: 'linear' });
			// a frame callback runs before this frame's layout and resize observers: what it sees is what the last frame painted
			await new Promise<void>((done) => {
				const tickFn = () => {
					if (anim.playState === 'finished') return done();
					samples.push(painted());
					widths.push(canvas.width);
					requestAnimationFrame(tickFn);
				};
				requestAnimationFrame(tickFn);
			});
			return { samples, widths: new Set(widths).size };
		});
		// the backing store really changed size on several frames, and every frame had a picture
		expect(r.widths).toBeGreaterThan(3);
		expect(r.samples.length).toBeGreaterThanOrEqual(4);
		expect(r.samples.filter((n) => n === 0)).toEqual([]);
	});

	test('unmounting while the first resize is still queued throws nothing, and nothing runs after destroy', async ({ h }) => {
		const frames = await h.page.evaluate(async () => {
			const w = window as any;
			let raf = 0;
			const real = window.requestAnimationFrame;
			// mount (its sync part queues the first resize), then unmount before that resize runs
			const p = w.__h.mount('Network', { sample: 'small' });
			w.__h.clear();
			await p.catch(() => {});
			w.__h.clear();
			// nothing the component scheduled may run after destroy: no more frames requested
			window.requestAnimationFrame = (cb: FrameRequestCallback) => {
				raf++;
				return real(cb);
			};
			await new Promise((r) => setTimeout(r, 100));
			window.requestAnimationFrame = real;
			return raf;
		});
		await h.settle(50);
		// the fixture fails the test on any page error (the unhandled rejection reading getBoundingClientRect of null)
		expect(h.errors).toEqual([]);
		expect(frames).toBe(0);
	});
});
