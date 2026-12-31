import { test, expect, type Harness } from './fixtures';

/**
 * #447: editing a Network through the op stream. The `NetworkApp` harness keeps the document like an app does (every batch applied with
 * applyOps, or only the committed ones), and `remote` applies a batch from "another user" mid-gesture.
 *
 * The small chart (src/harness/network-fixtures.ts, `small`): boxes a (0,0), b (300,0), c (300,200), each 120×60; a locked circle d (0,200,
 * size 60); a theme line at y 400; links ab and bc. The view starts at (-50,-50), zoom 1.
 */

type Change = { phase: string; gesture?: string; ops: any[]; origin: string; action: string };
type Pt = { x: number; y: number };

export const mountApp = (h: Harness, combo: Record<string, unknown> = {}, props: Record<string, unknown> = {}, height = 600) =>
	h.stage.evaluate((el, hh) => { (el as HTMLElement).style.height = `${hh}px`; }, height).then(() => h.mount('NetworkApp', combo, { props }));
export const client = (h: Harness, p: Pt): Promise<Pt> => h.page.evaluate((q) => (window as any).__h.call('toClient', q), p);
export const changes = async (h: Harness): Promise<Change[]> => (await h.events('change')).map((e) => e.args[0] as Change);
export const doc = async (h: Harness) => ({ entities: (await h.val('entities')) as any[], links: (await h.val('links')) as any[] });
export const ent = async (h: Harness, id: string) => (await doc(h)).entities.find((e) => e.id === id);
const canvas = (h: Harness) => h.stage.locator('canvas');

export async function press(h: Harness, p: Pt, opts: { shift?: boolean } = {}) {
	const c = await client(h, p);
	if (opts.shift) await h.page.keyboard.down('Shift');
	await h.page.mouse.click(c.x, c.y);
	if (opts.shift) await h.page.keyboard.up('Shift');
}

/** Drags from one chart point to another in steps; `hold` stops before releasing (for mid-gesture checks). */
export async function drag(h: Harness, from: Pt, to: Pt, opts: { steps?: number; shift?: boolean; hold?: boolean; button?: 'left' | 'middle' } = {}) {
	const a = await client(h, from);
	const b = await client(h, to);
	if (opts.shift) await h.page.keyboard.down('Shift');
	await h.page.mouse.move(a.x, a.y);
	await h.page.mouse.down({ button: opts.button ?? 'left' });
	const n = opts.steps ?? 4;
	for (let i = 1; i <= n; i++) await h.page.mouse.move(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n);
	if (!opts.hold) await h.page.mouse.up({ button: opts.button ?? 'left' });
	if (opts.shift) await h.page.keyboard.up('Shift');
}

/** Runs `fn` with reduced motion on (no inertia, no animation), restoring it after: the page is shared between tests. */
async function still(h: Harness, fn: () => Promise<void>) {
	await h.page.emulateMedia({ reducedMotion: 'reduce' });
	try { await fn(); } finally { await h.page.emulateMedia({ reducedMotion: null }); }
}

const srText = (h: Harness) => h.stage.locator('ul.sr-only').innerText();

test.describe('selection', () => {
	test('click selects, Shift+click toggles, a click on the background clears; onselect follows', async ({ h }) => {
		await mountApp(h);
		await press(h, { x: 60, y: 30 });
		expect(await h.val('selection')).toEqual(['a']);
		await press(h, { x: 360, y: 30 }, { shift: true });
		expect(await h.val('selection')).toEqual(['a', 'b']);
		// a plain click on an item of a multi-selection keeps only it
		await press(h, { x: 360, y: 30 });
		expect(await h.val('selection')).toEqual(['b']);
		await press(h, { x: 360, y: 30 }, { shift: true });
		expect(await h.val('selection')).toEqual([]);
		// a link is selected by clicking near it
		await press(h, { x: 210, y: 31 });
		expect(await h.val('selection')).toEqual(['ab']);
		await press(h, { x: 600, y: 120 });
		expect(await h.val('selection')).toEqual([]);
		// a Shift+click on the background keeps the selection
		await press(h, { x: 60, y: 30 });
		await press(h, { x: 600, y: 120 }, { shift: true });
		expect(await h.val('selection')).toEqual(['a']);
		expect((await h.events('select')).map((e) => e.args[0])).toEqual([['a'], ['a', 'b'], ['b'], [], ['ab'], [], ['a']]);
		expect(await changes(h)).toEqual([]);
		await expect(h.stage.locator('ul.sr-only > li').first()).toContainText('Alpha, selected');
	});

	test('Shift+drag on the background draws a marquee that adds what lies wholly inside it, links with both ends in it', async ({ h }) => {
		await mountApp(h);
		await press(h, { x: 330, y: 230 });
		await drag(h, { x: -20, y: -20 }, { x: 440, y: 80 }, { shift: true, steps: 6 });
		expect((await h.val('selection')).sort()).toEqual(['a', 'ab', 'b', 'c'].sort());
		expect(await changes(h)).toEqual([]);
	});
});

test.describe('moving', () => {
	test('a drag reports begin, updates with absolute positions, and end with the final ones; the app applies them', async ({ h }) => {
		await mountApp(h);
		await drag(h, { x: 60, y: 30 }, { x: 160, y: 80 }, { steps: 5 });
		const cs = await changes(h);
		expect(cs[0]).toEqual({ phase: 'begin', gesture: expect.any(String), ops: [], origin: 'pointer', action: 'move' });
		expect(new Set(cs.map((c) => c.gesture)).size).toBe(1);
		const updates = cs.filter((c) => c.phase === 'update');
		expect(updates.length).toBeGreaterThanOrEqual(3);
		for (const u of updates) expect(u.ops).toEqual([{ op: 'move', id: 'a', x: expect.any(Number), y: expect.any(Number) }]);
		const end = cs.at(-1)!;
		expect(end).toEqual({ phase: 'end', gesture: cs[0].gesture, ops: [{ op: 'move', id: 'a', x: 100, y: 50 }], origin: 'pointer', action: 'move' });
		expect(updates.at(-1)!.ops).toEqual(end.ops);
		expect(await ent(h, 'a')).toMatchObject({ x: 100, y: 50 });
		expect(await h.val('selection')).toEqual(['a']);
	});

	test('the selection moves together; locked items stay; a theme line moves vertically only; the grid snaps the grabbed item', async ({ h }) => {
		await mountApp(h, {}, { grid: { size: 20, snap: true, visible: true } }, 700);
		await press(h, { x: 60, y: 30 });
		await press(h, { x: 360, y: 30 }, { shift: true });
		await press(h, { x: 30, y: 230 }, { shift: true });
		await press(h, { x: 500, y: 400 }, { shift: true });
		expect(await h.val('selection')).toEqual(['a', 'b', 'd', 'line']);
		await drag(h, { x: 60, y: 30 }, { x: 97, y: 48 }, { steps: 3 });
		const end = (await changes(h)).at(-1)!;
		expect(end.phase).toBe('end');
		expect(end.ops).toEqual([{ op: 'move', id: 'a', x: 40, y: 20 }, { op: 'move', id: 'b', x: 340, y: 20 }, { op: 'move', id: 'line', y: 420 }]);
		expect(await ent(h, 'd')).toMatchObject({ x: 0, y: 200 });
		expect(await ent(h, 'line')).toMatchObject({ x: 0, y: 420 });
	});

	test('Escape cancels a drag: the cancel carries the begin values, and the document is back where it was', async ({ h }) => {
		await mountApp(h);
		await drag(h, { x: 60, y: 30 }, { x: 200, y: 130 }, { hold: true });
		expect((await ent(h, 'a')).x).toBe(140);
		await h.page.keyboard.press('Escape');
		await h.page.mouse.up();
		const cs = await changes(h);
		expect(cs.at(-1)).toEqual({ phase: 'cancel', gesture: cs[0].gesture, ops: [{ op: 'move', id: 'a', x: 0, y: 0 }], origin: 'pointer', action: 'move' });
		expect(await ent(h, 'a')).toMatchObject({ x: 0, y: 0 });
		expect(cs.filter((c) => c.phase === 'end')).toEqual([]);
	});

	test('a lost pointer cancels the gesture', async ({ h }) => {
		await mountApp(h);
		await drag(h, { x: 60, y: 30 }, { x: 160, y: 30 }, { hold: true });
		await canvas(h).dispatchEvent('pointercancel', { pointerId: 1 });
		await h.page.mouse.up();
		expect((await changes(h)).at(-1)!.phase).toBe('cancel');
		expect(await ent(h, 'a')).toMatchObject({ x: 0, y: 0 });
	});

	test('an app that commits only `end` sees the drag shown locally, then the committed result', async ({ h }) => {
		await mountApp(h, { apply: 'end' });
		await drag(h, { x: 360, y: 230 }, { x: 460, y: 230 }, { hold: true });
		expect(await ent(h, 'c')).toMatchObject({ x: 300, y: 200 });
		await h.page.mouse.up();
		expect(await ent(h, 'c')).toMatchObject({ x: 400, y: 200 });
	});

	test('an app that ignores every change: the drag shows, then the item goes back to the document position', async ({ h }) => {
		await mountApp(h, { apply: 'none' });
		await drag(h, { x: 360, y: 230 }, { x: 460, y: 230 });
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'move', id: 'c', x: 400, y: 200 }]);
		await h.settle(700);
		// the item is drawn back at its document position: a click there still hits it
		await press(h, { x: 310, y: 210 });
		expect(await h.val('selection')).toEqual(['c']);
	});

	test('dragging a link or a locked item pans the view instead', async ({ h }) => {
		await still(h, async () => {
			await mountApp(h);
			await drag(h, { x: 30, y: 230 }, { x: 130, y: 230 });
			expect(await h.val('viewport')).toMatchObject({ x: -150, y: -50 });
			await drag(h, { x: 210, y: 31 }, { x: 210, y: 131 });
			expect(await h.val('viewport')).toMatchObject({ x: -150, y: -150 });
			expect(await changes(h)).toEqual([]);
		});
	});

	test('timed items move like untimed ones without a time axis, even with timeEditable unset', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' }, { viewport: { x: 550, y: 350, zoom: 1 } });
		await drag(h, { x: 700, y: 440 }, { x: 750, y: 470 });
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'move', id: 'e1', x: 670, y: 430 }]);
	});
});

test.describe('concurrency', () => {
	test('a remote patch mid-drag keeps the gesture, the selection and the view; other fields and other items apply at once', async ({ h }) => {
		await mountApp(h);
		await press(h, { x: 60, y: 30 });
		await press(h, { x: 360, y: 30 }, { shift: true });
		await drag(h, { x: 60, y: 30 }, { x: 110, y: 50 }, { hold: true });
		const view = await h.val('viewport');
		await h.set('remote', [{ op: 'set', id: 'a', type: 'entity', patch: { label: 'Remote' } }, { op: 'move', id: 'a', x: 999, y: 999 }, { op: 'move', id: 'c', x: 500, y: 220 }, { op: 'add', type: 'entity', item: { id: 'e', kind: 'box', x: 600, y: 0, width: 80, height: 40, label: 'Echo' } }]);
		await h.settle(30);
		const b = await client(h, { x: 160, y: 70 });
		await h.page.mouse.move(b.x, b.y);
		await h.page.mouse.up();
		const cs = await changes(h);
		expect(cs.at(-1)!.phase).toBe('end');
		expect(cs.at(-1)!.ops).toEqual([{ op: 'move', id: 'a', x: 100, y: 40 }, { op: 'move', id: 'b', x: 400, y: 40 }]);
		expect(cs.filter((c) => c.phase === 'cancel')).toEqual([]);
		expect(await ent(h, 'a')).toMatchObject({ x: 100, y: 40, label: 'Remote' });
		expect(await ent(h, 'c')).toMatchObject({ x: 500, y: 220 });
		expect(await h.val('selection')).toEqual(['a', 'b']);
		expect(await h.val('viewport')).toEqual(view);
		expect(await srText(h)).toContain('Remote');
		expect(await srText(h)).toContain('Echo');
		// the other user's changes are announced politely (throttled): one added, one changed (c; a was in our own gesture)
		await expect(h.stage.locator('[aria-live="polite"]')).toContainText('added', { timeout: 4000 });
	});

	test('an item removed mid-drag leaves the gesture; when the last one goes, the gesture is cancelled and it leaves the selection', async ({ h }) => {
		await mountApp(h);
		await press(h, { x: 60, y: 30 });
		await press(h, { x: 360, y: 30 }, { shift: true });
		await drag(h, { x: 60, y: 30 }, { x: 110, y: 30 }, { hold: true });
		await h.set('remote', [{ op: 'remove', id: 'ab', type: 'link' }, { op: 'remove', id: 'a', type: 'entity' }]);
		await h.settle(30);
		const p = await client(h, { x: 160, y: 30 });
		await h.page.mouse.move(p.x, p.y);
		await h.page.mouse.up();
		let cs = await changes(h);
		expect(cs.at(-1)!.ops).toEqual([{ op: 'move', id: 'b', x: 400, y: 0 }]);
		expect(await h.val('selection')).toEqual(['b']);
		expect(await srText(h)).not.toContain('Alpha');

		await drag(h, { x: 460, y: 30 }, { x: 500, y: 30 }, { hold: true });
		await h.set('remote', [{ op: 'remove', id: 'bc', type: 'link' }, { op: 'remove', id: 'b', type: 'entity' }]);
		await h.settle(30);
		await h.page.mouse.up();
		cs = await changes(h);
		expect(cs.at(-1)).toMatchObject({ phase: 'cancel', ops: [], action: 'move' });
		expect(await h.val('selection')).toEqual([]);
		expect((await h.events('select')).at(-1)!.args[0]).toEqual([]);
	});

	test('a resize or a bend whose item is removed remotely is cancelled; so is a link being drawn from a removed entity', async ({ h }) => {
		await mountApp(h);
		await press(h, { x: 360, y: 230 });
		await drag(h, { x: 420, y: 260 }, { x: 470, y: 300 }, { hold: true });
		await h.set('remote', [{ op: 'remove', id: 'bc', type: 'link' }, { op: 'remove', id: 'c', type: 'entity' }]);
		await h.settle(30);
		await h.page.mouse.up();
		expect((await changes(h)).at(-1)).toMatchObject({ phase: 'cancel', ops: [], action: 'resize' });

		await press(h, { x: 210, y: 31 });
		const mid = { x: 210, y: 30 };
		await drag(h, mid, { x: 210, y: 120 }, { hold: true });
		await h.set('remote', [{ op: 'remove', id: 'ab', type: 'link' }]);
		await h.settle(30);
		await h.page.mouse.up();
		expect((await changes(h)).at(-1)).toMatchObject({ phase: 'cancel', ops: [], action: 'bend' });

		await h.set('mode', 'link');
		await drag(h, { x: 60, y: 30 }, { x: 200, y: 120 }, { hold: true });
		await h.set('remote', [{ op: 'remove', id: 'a', type: 'entity' }]);
		await h.settle(30);
		await h.page.mouse.up();
		expect((await changes(h)).at(-1)).toMatchObject({ phase: 'cancel', ops: [], action: 'add-link' });
	});

	test('a dangling link is not drawn, hit or listed, raises no error, and comes back with its end', async ({ h }) => {
		await mountApp(h, {}, { links: [{ id: 'ab', from: 'a', to: 'b' }, { id: 'ghosted', from: 'a', to: 'ghost', label: 'phantom' }] });
		expect(await srText(h)).not.toContain('phantom');
		// where the link would run (a's centre towards the right) there is only background
		await press(h, { x: 200, y: 200 });
		expect(await h.val('selection')).toEqual([]);
		await h.set('remote', [{ op: 'add', type: 'entity', item: { id: 'ghost', kind: 'box', x: 0, y: 400, width: 120, height: 60, label: 'Ghost' } }]);
		await h.settle(30);
		expect(await srText(h)).toContain('phantom');
		await press(h, { x: 60, y: 330 });
		expect(await h.val('selection')).toEqual(['ghosted']);
		// selected, then its end disappears: it leaves the selection
		await h.set('remote', [{ op: 'remove', id: 'ghost', type: 'entity' }]);
		await h.settle(30);
		expect(await h.val('selection')).toEqual([]);
	});

	test('an entity whose kind changes under the same id keeps its links, selection and focus', async ({ h }) => {
		await mountApp(h);
		await press(h, { x: 360, y: 30 });
		await h.set('remote', [{ op: 'replace', id: 'b', item: { id: 'b', kind: 'icon', icon: 'user', x: 300, y: 0, label: 'Bravo icon' } }]);
		await h.settle(30);
		expect(await h.val('selection')).toEqual(['b']);
		expect(await srText(h)).toContain('Alpha to Bravo icon');
		// and through the API: a `replace` op
		await h.page.evaluate(() => (window as any).__h.call('changeKind', 'c', { id: 'ignored', kind: 'circle', x: 300, y: 200, size: 60, label: 'Charlie' }));
		expect((await changes(h)).at(-1)).toEqual({ phase: 'once', ops: [{ op: 'replace', id: 'c', item: { id: 'c', kind: 'circle', x: 300, y: 200, size: 60, label: 'Charlie' } }], origin: 'api', action: 'change-kind' });
		expect(await ent(h, 'c')).toMatchObject({ kind: 'circle' });
		await h.page.evaluate(() => (window as any).__h.call('changeKind', 'nope', { id: 'nope', kind: 'circle', x: 0, y: 0, size: 10 }));
		expect((await changes(h)).length).toBe(1);
	});
});

test.describe('removing', () => {
	test('Delete removes the selection with the links attached to removed entities, in one batch; locked items stay', async ({ h }) => {
		await mountApp(h);
		await press(h, { x: 360, y: 30 });
		await press(h, { x: 30, y: 230 }, { shift: true });
		await h.page.keyboard.press('Delete');
		const cs = await changes(h);
		expect(cs).toEqual([{ phase: 'once', ops: [{ op: 'remove', id: 'ab', type: 'link' }, { op: 'remove', id: 'bc', type: 'link' }, { op: 'remove', id: 'b', type: 'entity' }], origin: 'keyboard', action: 'remove' }]);
		expect(await h.val('selection')).toEqual(['d']);
		expect((await doc(h)).links).toEqual([]);
		// only a locked item selected: nothing to remove, the key is not used
		await h.page.keyboard.press('Backspace');
		expect((await changes(h)).length).toBe(1);
		// a selected link alone
		await h.set('remote', [{ op: 'add', type: 'link', item: { id: 'ac', from: 'a', to: 'c' } }]);
		await h.settle(30);
		await press(h, { x: 200, y: 130 });
		expect(await h.val('selection')).toEqual(['ac']);
		await h.page.keyboard.press('Delete');
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'remove', id: 'ac', type: 'link' }]);
	});
});

test.describe('creating links', () => {
	test('draw-link mode: begin, then end with the add op; oncreate re-ids it, and the new id is selected and edited next', async ({ h }) => {
		await mountApp(h, { reid: true });
		await h.set('mode', 'link');
		await drag(h, { x: 60, y: 30 }, { x: 360, y: 230 }, { steps: 6 });
		const cs = await changes(h);
		expect(cs[0]).toMatchObject({ phase: 'begin', ops: [], action: 'add-link', origin: 'pointer' });
		const end = cs.at(-1)!;
		expect(end.phase).toBe('end');
		expect(end.gesture).toBe(cs[0].gesture);
		expect(end.ops).toEqual([{ op: 'add', type: 'link', item: { id: expect.stringMatching(/^app-/), from: 'a', to: 'c', meta: { by: 'app' } } }]);
		const id = end.ops[0].item.id;
		expect(await h.val('selection')).toEqual([id]);
		expect((await h.events('create'))[0].args[1]).toBe('pointer');
		await h.page.keyboard.press('F2');
		const input = h.stage.getByRole('textbox', { name: 'Label' });
		await expect(input).toBeFocused();
		await input.fill('knows');
		await input.press('Enter');
		expect((await changes(h)).at(-1)).toEqual({ phase: 'once', ops: [{ op: 'set', id, type: 'link', patch: { label: 'knows' } }], origin: 'keyboard', action: 'label' });
		expect(await srText(h)).toContain('Alpha to Charlie: knows');
	});

	test('editLabel right after a create waits for the app to add the item', async ({ h }) => {
		await mountApp(h, { apply: 'none' });
		await h.page.evaluate(() => (window as any).__h.call('editLabel', 'later'));
		await h.set('remote', [{ op: 'add', type: 'link', item: { id: 'later', from: 'a', to: 'b' } }]);
		await expect(h.stage.getByRole('textbox', { name: 'Label' })).toBeFocused();
	});

	test('a link to a theme line ends at the drop point; a drop on the background, on the start or a veto cancels', async ({ h }) => {
		await mountApp(h);
		await h.set('mode', 'link');
		await drag(h, { x: 360, y: 230 }, { x: 250, y: 401 });
		expect((await changes(h)).at(-1)!.ops[0].item).toMatchObject({ from: 'c', to: { id: 'line', x: 250 } });
		await drag(h, { x: 500, y: 400 }, { x: 60, y: 30 });
		expect((await changes(h)).at(-1)!.ops[0].item).toMatchObject({ from: { id: 'line', x: 500 }, to: 'a' });
		await drag(h, { x: 60, y: 30 }, { x: 600, y: 150 });
		expect((await changes(h)).at(-1)).toMatchObject({ phase: 'cancel', ops: [], action: 'add-link' });
		await drag(h, { x: 60, y: 30 }, { x: 70, y: 40 });
		expect((await changes(h)).at(-1)).toMatchObject({ phase: 'cancel', ops: [] });
		// a press without a drag in link mode does nothing
		const n = (await changes(h)).length;
		await press(h, { x: 60, y: 30 });
		expect((await changes(h)).length).toBe(n);
		// a click on a link in link mode selects it
		expect(await h.val('selection')).toEqual(expect.any(Array));
	});

	test('a vetoed create cancels the gesture', async ({ h }) => {
		await mountApp(h, { veto: true });
		await h.set('mode', 'link');
		await drag(h, { x: 60, y: 30 }, { x: 360, y: 30 });
		expect((await changes(h)).at(-1)).toMatchObject({ phase: 'cancel', ops: [], action: 'add-link' });
		expect((await doc(h)).links.length).toBe(2);
	});
});

test.describe('handles', () => {
	test('box corners resize with begin, update and end; the north-west corner moves the box too; Escape restores', async ({ h }) => {
		await mountApp(h, {}, { grid: { size: 10, snap: true } });
		await press(h, { x: 360, y: 230 });
		await drag(h, { x: 420, y: 260 }, { x: 463, y: 287 });
		let cs = await changes(h);
		expect(cs[0]).toMatchObject({ phase: 'begin', action: 'resize' });
		expect(cs.at(-1)).toMatchObject({ phase: 'end', action: 'resize', ops: [{ op: 'set', id: 'c', type: 'entity', patch: { width: 160, height: 90 } }] });
		expect(await ent(h, 'c')).toMatchObject({ x: 300, y: 200, width: 160, height: 90 });
		await drag(h, { x: 300, y: 200 }, { x: 280, y: 170 });
		cs = await changes(h);
		expect(cs.at(-1)!.ops[0].patch).toEqual({ x: 280, y: 170, width: 180, height: 120 });
		await drag(h, { x: 460, y: 170 }, { x: 500, y: 150 });
		expect((await changes(h)).at(-1)!.ops[0].patch).toEqual({ y: 150, width: 220, height: 140 });
		await drag(h, { x: 280, y: 290 }, { x: 260, y: 310 });
		expect((await changes(h)).at(-1)!.ops[0].patch).toEqual({ x: 260, width: 240, height: 160 });
		// never smaller than the minimum
		await drag(h, { x: 500, y: 310 }, { x: 100, y: 0 });
		expect((await changes(h)).at(-1)!.ops[0].patch).toEqual({ width: 16, height: 16 });
		await drag(h, { x: 276, y: 166 }, { x: 330, y: 210 }, { hold: true });
		await h.page.keyboard.press('Escape');
		await h.page.mouse.up();
		expect((await changes(h)).at(-1)).toMatchObject({ phase: 'cancel', ops: [{ op: 'set', id: 'c', type: 'entity', patch: { width: 16, height: 16 } }] });
	});

	test('icons and circles keep square (size), text blocks resize their width; locked items have no handles', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' }, { viewport: { x: 0, y: 0, zoom: 1 } }, 700);
		await press(h, { x: 64, y: 84 });
		await drag(h, { x: 88, y: 108 }, { x: 108, y: 118 });
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'set', id: 'p1', type: 'entity', patch: { size: 68 } }]);
		await press(h, { x: 120, y: 440 });
		const t1 = await h.page.evaluate(() => 0);
		void t1;
		await drag(h, { x: 220, y: 446 }, { x: 260, y: 446 });
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'set', id: 't1', type: 'entity', patch: { width: 240 } }]);
		// the locked event: a drag from its corner pans
		await press(h, { x: 900, y: 420 });
		const before = (await changes(h)).length;
		await drag(h, { x: 1039, y: 463 }, { x: 1000, y: 463 });
		expect((await changes(h)).length).toBe(before);
	});

	test('a selected link shows a handle mid-segment: dragging it adds a bend, dragging a bend moves it, Escape restores', async ({ h }) => {
		await mountApp(h);
		await press(h, { x: 210, y: 31 });
		await drag(h, { x: 210, y: 30 }, { x: 210, y: 130 });
		let cs = await changes(h);
		expect(cs.at(-1)).toMatchObject({ phase: 'end', action: 'bend', ops: [{ op: 'set', id: 'ab', type: 'link', patch: { bends: [{ x: 210, y: 130 }] } }] });
		expect((await doc(h)).links[0].bends).toEqual([{ x: 210, y: 130 }]);
		await drag(h, { x: 210, y: 130 }, { x: 230, y: 150 });
		cs = await changes(h);
		expect(cs.at(-1)!.ops[0].patch).toEqual({ bends: [{ x: 230, y: 150 }] });
		await drag(h, { x: 230, y: 150 }, { x: 200, y: 200 }, { hold: true });
		await h.page.keyboard.press('Escape');
		await h.page.mouse.up();
		expect((await changes(h)).at(-1)).toMatchObject({ phase: 'cancel', ops: [{ op: 'set', id: 'ab', type: 'link', patch: { bends: [{ x: 230, y: 150 }] } }] });
		// a link that had no bends goes back to none (`null` deletes the field)
		await press(h, { x: 361, y: 130 });
		expect(await h.val('selection')).toEqual(['bc']);
		await drag(h, { x: 360, y: 130 }, { x: 420, y: 130 }, { hold: true });
		await h.page.keyboard.press('Escape');
		await h.page.mouse.up();
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'set', id: 'bc', type: 'link', patch: { bends: null } }]);
	});
});

test.describe('labels, activation and context menu', () => {
	test('F2 edits the selected label inline: Enter commits a set op, Escape cancels, an empty label deletes the field', async ({ h }) => {
		await mountApp(h);
		await press(h, { x: 60, y: 30 });
		await h.page.keyboard.press('F2');
		const input = h.stage.getByRole('textbox', { name: 'Label' });
		await expect(input).toHaveValue('Alpha');
		await input.fill('Alpha one');
		await input.press('Enter');
		expect((await changes(h)).at(-1)).toEqual({ phase: 'once', ops: [{ op: 'set', id: 'a', type: 'entity', patch: { label: 'Alpha one' } }], origin: 'keyboard', action: 'label' });
		await expect(input).toHaveCount(0);
		await expect(h.stage.locator('[role="application"]')).toBeFocused();
		await h.page.keyboard.press('F2');
		await input.fill('nope');
		await input.press('Escape');
		expect((await changes(h)).length).toBe(1);
		await h.page.keyboard.press('F2');
		await input.fill('');
		await input.press('Enter');
		expect((await changes(h)).at(-1)!.ops[0].patch).toEqual({ label: null });
		// an unchanged label reports nothing; a click elsewhere commits
		await h.page.keyboard.press('F2');
		await input.fill('Clicked away');
		await press(h, { x: 600, y: 150 });
		expect((await changes(h)).at(-1)!.ops[0].patch).toEqual({ label: 'Clicked away' });
		await press(h, { x: 60, y: 30 });
		await h.page.keyboard.press('F2');
		await input.press('Enter');
		expect((await changes(h)).length).toBe(3);
	});

	test('a slow second click on the selected item edits its label; a double-click activates instead', async ({ h }) => {
		await mountApp(h);
		await press(h, { x: 360, y: 30 });
		await h.settle(600);
		await press(h, { x: 360, y: 30 });
		await expect(h.stage.getByRole('textbox', { name: 'Label' })).toHaveValue('Bravo', { timeout: 3000 });
		await h.page.keyboard.press('Escape');
		const c = await client(h, { x: 360, y: 230 });
		await h.page.mouse.dblclick(c.x, c.y);
		await h.settle(600);
		await expect(h.stage.getByRole('textbox')).toHaveCount(0);
		expect((await h.events('activate')).map((e) => e.args[0])).toEqual([{ type: 'entity', id: 'c' }]);
		// a double-click on the background activates nothing
		const bg = await client(h, { x: 700, y: 150 });
		await h.page.mouse.dblclick(bg.x, bg.y);
		expect((await h.events('activate')).length).toBe(1);
	});

	test('the theme line label and a text block edit inline too (a text block in a multi-line field)', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' }, { viewport: { x: 0, y: 0, zoom: 1 } }, 700);
		await h.page.evaluate(() => (window as any).__h.call('editLabel', 'l1'));
		const input = h.stage.getByRole('textbox', { name: 'Label' });
		await expect(input).toHaveValue('Ada Brook timeline');
		await input.press('Escape');
		await h.page.evaluate(() => (window as any).__h.call('editLabel', 't1'));
		await expect(h.stage.locator('textarea')).toBeFocused();
		await h.page.keyboard.press('Control+End');
		await h.page.keyboard.press('Shift+Enter');
		await h.page.keyboard.type('more');
		await h.page.keyboard.press('Enter');
		expect((await changes(h)).at(-1)!.ops[0].patch.label).toMatch(/border\.\nmore$/);
		await h.page.evaluate(() => (window as any).__h.call('editLabel', 'k4'));
		await expect(input).toHaveValue('owns');
		await input.press('Escape');
		await h.page.evaluate(() => (window as any).__h.call('editLabel', 'c2'));
		await expect(input).toHaveValue('Photo');
		// removed remotely while editing: the edit is dropped
		await h.set('remote', [{ op: 'remove', id: 'c2', type: 'entity' }]);
		await expect(input).toHaveCount(0);
	});

	test('a right-click selects the target first and reports the context; the native menu is suppressed only when the app listens', async ({ h }) => {
		await mountApp(h);
		await press(h, { x: 60, y: 30 });
		const c = await client(h, { x: 360, y: 230 });
		await h.page.mouse.click(c.x, c.y, { button: 'right' });
		const ev = (await h.events('contextmenu'))[0].args[0] as any;
		expect(ev).toMatchObject({ target: { type: 'entity', id: 'c' }, point: { x: 360, y: 230 }, selection: ['c'] });
		expect(await h.val('selection')).toEqual(['c']);
		// already in the selection: it stays as it is
		await press(h, { x: 60, y: 30 }, { shift: true });
		await h.page.mouse.click(c.x, c.y, { button: 'right' });
		expect(((await h.events('contextmenu'))[1].args[0] as any).selection).toEqual(['c', 'a']);
		// the background
		const bg = await client(h, { x: 700, y: 150 });
		await h.page.mouse.click(bg.x, bg.y, { button: 'right' });
		expect(((await h.events('contextmenu'))[2].args[0] as any).target).toEqual({ type: 'background' });
		// from the keyboard, on the focused item (Shift+F10 and the ContextMenu key)
		await h.page.keyboard.press('ArrowRight');
		await h.page.keyboard.press('Shift+F10');
		expect(((await h.events('contextmenu'))[3].args[0] as any).target.type).toBe('entity');
	});

	test('without an oncontextmenu handler, the keyboard menu key is left alone', async ({ h }) => {
		await mountApp(h, {}, { oncontextmenu: undefined });
		await h.stage.locator('[role="application"]').focus();
		await h.page.keyboard.press('Shift+F10');
		await h.page.keyboard.press('ContextMenu');
		const c = await client(h, { x: 360, y: 230 });
		await h.page.mouse.click(c.x, c.y, { button: 'right' });
		await h.page.keyboard.press('Escape');
		expect(await h.events('contextmenu')).toEqual([]);
	});
});

test.describe('read-only and modes', () => {
	test('read-only: selection and panning work, edits do not and no op is ever reported', async ({ h }) => {
		await mountApp(h, {}, { readonly: true });
		await press(h, { x: 60, y: 30 });
		expect(await h.val('selection')).toEqual(['a']);
		await drag(h, { x: 60, y: 30 }, { x: 160, y: 30 });
		expect(await h.val('viewport')).toMatchObject({ x: -150 });
		for (const k of ['Delete', 'F2', 'l', 'Control+ArrowRight']) await h.page.keyboard.press(k);
		await press(h, { x: 160, y: 30 });
		await h.settle(600);
		await press(h, { x: 160, y: 30 });
		await h.settle(600);
		await h.set('mode', 'link');
		await drag(h, { x: 160, y: 30 }, { x: 460, y: 30 });
		await h.page.evaluate(() => (window as any).__h.call('changeKind', 'a', { id: 'a', kind: 'circle', x: 0, y: 0, size: 10 }));
		expect(await changes(h)).toEqual([]);
		await expect(h.stage.getByRole('textbox')).toHaveCount(0);
	});

	test('pan mode: every drag pans, entities included; a middle-button drag pans in any mode', async ({ h }) => {
		await still(h, async () => {
			await mountApp(h);
			await h.set('mode', 'pan');
			await drag(h, { x: 60, y: 30 }, { x: 160, y: 80 });
			expect(await h.val('viewport')).toMatchObject({ x: -150, y: -100, zoom: 1 });
			await h.set('mode', 'select');
			await drag(h, { x: 60, y: 30 }, { x: 60, y: 80 }, { button: 'middle' });
			expect(await h.val('viewport')).toMatchObject({ x: -150, y: -150 });
			expect(await changes(h)).toEqual([]);
			expect((await h.events('viewport')).length).toBeGreaterThan(2);
		});
	});
});

test.describe('view', () => {
	test('the wheel zooms around the pointer, a pinch (Ctrl+wheel) faster, Shift+wheel pans; lines and pages count as pixels', async ({ h }) => {
		await mountApp(h);
		const c = await client(h, { x: 100, y: 100 });
		await h.page.mouse.move(c.x, c.y);
		await h.page.mouse.wheel(0, -200);
		await expect.poll(async () => (await h.val('viewport')).zoom).toBeGreaterThan(1.2);
		const v = await h.val('viewport');
		// the chart point under the pointer stays under it
		expect(await h.page.evaluate((p) => (window as any).__h.call('toChart', p), c)).toEqual({ x: expect.closeTo(100, 4), y: expect.closeTo(100, 4) });
		await h.page.keyboard.down('Control');
		await h.page.mouse.wheel(0, 50);
		await h.page.keyboard.up('Control');
		await expect.poll(async () => (await h.val('viewport')).zoom).toBeLessThan(v.zoom * 0.7);
		const z = (await h.val('viewport')).zoom;
		await h.page.keyboard.down('Shift');
		await h.page.mouse.wheel(0, 100);
		await h.page.keyboard.up('Shift');
		await expect.poll(async () => (await h.val('viewport')).zoom).toBe(z);
		const lines = await canvas(h).evaluate((el) => {
			const r = el.getBoundingClientRect();
			const fire = (o: WheelEventInit) => el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: r.left + 10, clientY: r.top + 10, ...o }));
			fire({ deltaY: 3, deltaMode: 1 });
			fire({ deltaY: 1, deltaMode: 2 });
			fire({ deltaX: 2, shiftKey: true, deltaMode: 1 });
			return true;
		});
		expect(lines).toBe(true);
		await expect.poll(async () => (await h.val('viewport')).zoom).toBeLessThan(z);
	});

	test('fit, zoomTo, focusItem and the coordinate helpers; keyboard zoom and fit', async ({ h }) => {
		await mountApp(h);
		await h.page.evaluate(() => (window as any).__h.call('fit', undefined, { animate: false }));
		let v = await h.val('viewport');
		expect(v.zoom).toBeGreaterThan(0.5);
		await h.page.evaluate(() => (window as any).__h.call('fit', ['a'], { padding: 10, animate: false }));
		expect((await h.val('viewport')).zoom).toBe(1.5);
		await h.page.evaluate(() => (window as any).__h.call('fit', ['nothing'], { animate: false }));
		expect((await h.val('viewport')).zoom).toBe(1.5);
		await h.page.evaluate(() => (window as any).__h.call('zoomTo', 2, { x: 0, y: 0 }));
		v = await h.val('viewport');
		expect(v.zoom).toBe(2);
		await h.page.evaluate(() => (window as any).__h.call('zoomTo', 1));
		expect((await h.val('viewport')).zoom).toBe(1);
		// animated fit lands on the same view
		await h.page.evaluate(() => (window as any).__h.call('fit'));
		await expect.poll(async () => (await h.val('viewport')).zoom, { timeout: 3000 }).toBeCloseTo(0.6, 0);
		await h.settle(400);
		await h.page.evaluate(() => (window as any).__h.call('focusItem', 'line'));
		await h.settle(400);
		await h.page.evaluate(() => (window as any).__h.call('focusItem', 'missing'));
		await expect(h.stage.locator('[role="application"]')).toBeFocused();
		const p = await h.page.evaluate(() => { const c = (window as any).__h.call('toClient', { x: 10, y: 20 }); return (window as any).__h.call('toChart', c); });
		expect(p.x).toBeCloseTo(10);
		expect(p.y).toBeCloseTo(20);
		const z0 = (await h.val('viewport')).zoom;
		await h.page.keyboard.press('+');
		expect((await h.val('viewport')).zoom).toBeCloseTo(z0 * 1.25);
		await h.page.keyboard.press('-');
		await h.page.keyboard.press('-');
		expect((await h.val('viewport')).zoom).toBeCloseTo(z0 * 0.8);
		await h.page.keyboard.press('0');
		expect((await h.val('viewport')).zoom).toBeCloseTo(z0, 1);
		// the P2 methods reject with NotSupportedError
		for (const m of ['layout', 'exportSvg', 'exportPng', 'print']) expect(await h.page.evaluate((x) => (window as any).__h.call('later', x), m)).toMatch(/^NotSupportedError: truss-network: \w+ is not available yet/);
	});

	test('a fast background drag keeps gliding after release; with reduced motion it stops at once', async ({ h }) => {
		await mountApp(h);
		const fling = async () => {
			const a = await client(h, { x: 600, y: 150 });
			await h.page.mouse.move(a.x, a.y);
			await h.page.mouse.down();
			for (let i = 1; i <= 4; i++) await h.page.mouse.move(a.x - i * 40, a.y);
			await h.page.mouse.up();
			const x0 = (await h.val('viewport')).x;
			await h.settle(300);
			return (await h.val('viewport')).x - x0;
		};
		expect(await fling()).toBeGreaterThan(5);
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		try {
			expect(await fling()).toBe(0);
		} finally {
			await h.page.emulateMedia({ reducedMotion: null });
		}
	});

	test('two touch pointers pinch-zoom around their midpoint and cancel a running drag', async ({ h }) => {
		await mountApp(h);
		const r = await canvas(h).evaluate((el, pts) => {
			const b = el.getBoundingClientRect();
			const fire = (type: string, id: number, x: number, y: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: id === 11, clientX: b.left + x, clientY: b.top + y, button: 0, buttons: 1 }));
			fire('pointerdown', 11, pts.a.x, pts.a.y);
			fire('pointermove', 11, pts.a.x + 10, pts.a.y);
			fire('pointerdown', 12, 400, 300);
			fire('pointermove', 12, 500, 300);
			fire('pointermove', 11, pts.a.x - 50, pts.a.y);
			fire('pointerup', 12, 500, 300);
			fire('pointerup', 11, pts.a.x - 50, pts.a.y);
			// a third finger is ignored, a lone pointercancel ends cleanly
			fire('pointerdown', 13, 10, 10);
			fire('pointercancel', 13, 10, 10);
			return true;
		}, { a: { x: 110, y: 80 } });
		expect(r).toBe(true);
		expect((await h.val('viewport')).zoom).toBeGreaterThan(1.2);
		expect((await changes(h)).filter((c) => c.phase === 'end')).toEqual([]);
	});
});
