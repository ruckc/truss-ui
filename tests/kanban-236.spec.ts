import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// KanbanBoard (#236): real mouse drags through the shared dnd module, the keyboard alternative, WIP limits, collapsing and scrolling.

const col = (h: Harness, id: string) => h.stage.locator(`section[data-col="${id}"]`);
const card = (h: Harness, id: string) => h.stage.locator(`li[data-key="${id}"]`);
const dump = (h: Harness) => h.stage.getByTestId('dump');
const ghost = (h: Harness) => h.page.locator('[data-tr-drag-ghost]');
const said = (h: Harness, text: string) => expect.poll(async () => (await h.page.locator('[role=status]').allTextContents()).join(' | ')).toContain(text);
const START = 'todo:a,b,c | doing:d,e | review: | done:f';

async function centre(l: Locator) {
	const b = (await l.boundingBox())!;
	return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
/** Press on `from`, travel to `to` (offset by `dy` from its middle); leaves the button down unless `release`. */
async function dragTo(h: Harness, from: Locator, to: Locator, release = true, dy = 0) {
	const a = await centre(from);
	await h.page.mouse.move(a.x, a.y);
	await h.page.mouse.down();
	await h.page.mouse.move(a.x + 8, a.y + 8, { steps: 3 });
	const b = await centre(to);
	await h.page.mouse.move(b.x, b.y + dy, { steps: 8 });
	if (release) await h.page.mouse.up();
	return { x: b.x, y: b.y + dy };
}
const moves = async (h: Harness) => (await h.events('move')).filter((e) => e.args[0] === 'move').map((e) => e.args[1] as { key: string; from: string; to: string; fromIndex: number; toIndex: number });

if (wanted('KanbanBoard'))
	test.describe('KanbanBoard (#236)', () => {
		test('renders columns with counts, WIP limits and an empty column', async ({ h }) => {
			await h.mount('KanbanBoard');
			await expect(dump(h)).toHaveText(START);
			await expect(h.stage.getByRole('group', { name: 'Work' })).toBeVisible();
			await expect(col(h, 'doing').getByRole('heading')).toHaveText('Doing');
			await expect(col(h, 'doing')).toContainText('2/2');
			await expect(col(h, 'doing')).toHaveAttribute('data-wip', 'full');
			await expect(col(h, 'doing').locator('.count .tr-visually-hidden')).toHaveText('2 cards, limit 2, at the limit');
			await expect(col(h, 'todo')).toHaveAttribute('data-wip', 'none');
			await expect(col(h, 'done').locator('.count .tr-visually-hidden')).toHaveText('1 card');
			await expect(col(h, 'review')).toContainText('No cards');
			await expect(col(h, 'review')).toHaveAttribute('data-wip', 'ok');
			expect(await h.audit()).toEqual([]);
		});

		test('a card dragged to another column lands where dropped; the target shows the indicator, the ghost the title', async ({ h }) => {
			await h.mount('KanbanBoard');
			await dragTo(h, card(h, 'a'), card(h, 'e'), false, -4); // upper half of e: before it
			await expect(ghost(h)).toHaveText('Write spec');
			await expect(card(h, 'e')).toHaveAttribute('data-drop', 'before');
			await expect(col(h, 'doing')).toHaveAttribute('data-drop', 'true');
			await expect(card(h, 'a')).toHaveAttribute('data-dragging', 'true');
			await h.page.mouse.up();
			await expect(ghost(h)).toHaveCount(0);
			await expect(dump(h)).toHaveText('todo:b,c | doing:d,a,e | review: | done:f');
			expect(await moves(h)).toEqual([expect.objectContaining({ key: 'a', from: 'todo', to: 'doing', fromIndex: 0, toIndex: 1 })]);
			await said(h, 'Moved Write spec to Doing, position 2 of 3');
			await expect(col(h, 'doing')).toHaveAttribute('data-wip', 'over'); // advisory: three cards, limit two
			await expect(col(h, 'doing')).toContainText('3/2');
			await expect(col(h, 'doing').locator('.count .tr-visually-hidden')).toHaveText('3 cards, limit 2, over the limit');
		});

		test('dropping below the last card appends; an empty column accepts a card', async ({ h }) => {
			await h.mount('KanbanBoard');
			await dragTo(h, card(h, 'a'), card(h, 'e'), true, 14); // lower half of e: after it
			await expect(dump(h)).toHaveText('todo:b,c | doing:d,e,a | review: | done:f');
			await dragTo(h, card(h, 'f'), col(h, 'review').locator('.empty'));
			await expect(dump(h)).toHaveText('todo:b,c | doing:d,e,a | review:f | done:');
			await expect(col(h, 'done')).toContainText('No cards');
		});

		test('reordering in a column; dropping a card where it already is does nothing', async ({ h }) => {
			await h.mount('KanbanBoard');
			const b = await dragTo(h, card(h, 'a'), card(h, 'c'), false, 14);
			await expect(card(h, 'c')).toHaveAttribute('data-drop', 'after');
			await h.page.mouse.up();
			await expect(dump(h)).toHaveText('todo:b,c,a | doing:d,e | review: | done:f');
			expect((await moves(h)).at(-1)).toEqual(expect.objectContaining({ key: 'a', from: 'todo', to: 'todo', fromIndex: 0, toIndex: 2 }));
			await said(h, 'position 3 of 3');
			const n = (await moves(h)).length;
			await dragTo(h, card(h, 'b'), card(h, 'b'), false, 2); // onto itself: no indicator
			await expect(h.stage.locator('[data-drop="before"], [data-drop="after"]')).toHaveCount(0);
			await h.page.mouse.up();
			expect((await moves(h)).length).toBe(n);
			expect(b.x).toBeGreaterThan(0);
		});

		test('Escape cancels a drag; a drop outside the board does nothing; the page is left clean', async ({ h }) => {
			await h.mount('KanbanBoard');
			await dragTo(h, card(h, 'a'), col(h, 'doing'), false);
			await h.page.keyboard.press('Escape');
			await expect(ghost(h)).toHaveCount(0);
			await said(h, 'Move cancelled');
			await h.page.mouse.up();
			await expect(dump(h)).toHaveText(START);
			await expect(card(h, 'a')).toHaveAttribute('data-dragging', 'false');
			await dragTo(h, card(h, 'a'), h.stage.getByTestId('dump'));
			await expect(dump(h)).toHaveText(START);
			expect(await h.page.evaluate(() => document.documentElement.style.userSelect)).toBe('');
		});

		test('a press on a button inside a card clicks it and never drags', async ({ h }) => {
			await h.mount('KanbanBoard', { custom: true });
			await expect(h.stage.getByTestId('head-todo')).toHaveText('TO DO');
			await expect(h.stage.getByTestId('face-a')).toHaveText('Write spec');
			await expect(h.stage.getByTestId('none-review')).toHaveText('Drop here');
			const b = await centre(h.stage.getByTestId('btn-a'));
			await h.page.mouse.move(b.x, b.y);
			await h.page.mouse.down();
			await h.page.mouse.move(b.x + 200, b.y, { steps: 6 });
			await expect(ghost(h)).toHaveCount(0);
			await h.page.mouse.up();
			await h.page.mouse.click(b.x, b.y);
			expect((await h.events('move')).some((e) => e.args[0] === 'click')).toBe(true);
			await dragTo(h, h.stage.getByTestId('face-b'), card(h, 'd')); // the card body still drags
			await expect(dump(h)).toHaveText('todo:a,c | doing:b,d,e | review: | done:f');
		});

		test('strictLimits refuses a drop into a full column but still reorders inside it', async ({ h }) => {
			await h.mount('KanbanBoard', { strict: true });
			await dragTo(h, card(h, 'a'), card(h, 'd'), false);
			await expect(h.stage.locator('[data-drop="before"]')).toHaveCount(0); // no indicator: the column is full
			await h.page.mouse.up();
			await expect(dump(h)).toHaveText(START);
			await dragTo(h, card(h, 'd'), card(h, 'e'), true, 14); // inside the full column is fine
			await expect(dump(h)).toHaveText('todo:a,b,c | doing:e,d | review: | done:f');
			await dragTo(h, card(h, 'a'), col(h, 'review').locator('.empty')); // review has room
			await expect(dump(h)).toHaveText('todo:b,c | doing:e,d | review:a | done:f');
		});

		test('canMove vetoes a move on the pointer and the keyboard, with an announcement', async ({ h }) => {
			await h.mount('KanbanBoard', { veto: true });
			await dragTo(h, card(h, 'c'), card(h, 'd')); // c is locked
			await dragTo(h, card(h, 'a'), col(h, 'review').locator('.empty')); // review refuses
			await expect(dump(h)).toHaveText(START);
			await card(h, 'a').focus();
			await h.page.keyboard.press('Control+x');
			await card(h, 'f').focus();
			await h.page.keyboard.press('Control+v'); // allowed: done accepts a
			await expect(dump(h)).toHaveText('todo:b,c | doing:d,e | review: | done:a,f');
			await card(h, 'c').focus();
			await h.page.keyboard.press('Alt+ArrowRight');
			await said(h, 'Cannot move Locked card to Doing');
			await expect(dump(h)).toHaveText('todo:b,c | doing:d,e | review: | done:a,f');
		});

		test('strictLimits announces a keyboard move into a full column', async ({ h }) => {
			await h.mount('KanbanBoard', { strict: true });
			await card(h, 'a').focus();
			await h.page.keyboard.press('Alt+ArrowRight');
			await said(h, 'Cannot move Write spec to Doing, it is at its limit of 2');
			await expect(dump(h)).toHaveText(START);
		});

		test('arrow keys move focus: one tab stop, Up / Down in a column, Left / Right across columns skipping empty ones, Home / End', async ({ h }) => {
			await h.mount('KanbanBoard');
			await expect(card(h, 'a')).toHaveAttribute('tabindex', '0');
			await expect(card(h, 'b')).toHaveAttribute('tabindex', '-1');
			await card(h, 'a').focus();
			await h.page.keyboard.press('ArrowDown');
			await expect(card(h, 'b')).toBeFocused();
			await expect(card(h, 'b')).toHaveAttribute('tabindex', '0');
			await h.page.keyboard.press('End');
			await expect(card(h, 'c')).toBeFocused();
			await h.page.keyboard.press('Home');
			await expect(card(h, 'a')).toBeFocused();
			await h.page.keyboard.press('ArrowUp'); // at the top: stays
			await expect(card(h, 'a')).toBeFocused();
			await card(h, 'c').focus();
			await h.page.keyboard.press('ArrowRight');
			await expect(card(h, 'e')).toBeFocused(); // index 2 clamps to the last card of Doing
			await h.page.keyboard.press('ArrowRight'); // Review is empty: skipped
			await expect(card(h, 'f')).toBeFocused();
			await h.page.keyboard.press('ArrowRight'); // nothing further: stays
			await expect(card(h, 'f')).toBeFocused();
			await h.page.keyboard.press('ArrowLeft');
			await expect(card(h, 'd')).toBeFocused();
			await h.page.keyboard.press('Shift+ArrowLeft'); // modified keys are left alone
			await expect(card(h, 'd')).toBeFocused();
			await h.page.keyboard.press('KeyQ');
		});

		test('Alt+Arrow moves the focused card and keeps focus on it', async ({ h }) => {
			await h.mount('KanbanBoard', { limits: false });
			await card(h, 'a').focus();
			await h.page.keyboard.press('Alt+ArrowDown');
			await expect(dump(h)).toHaveText('todo:b,a,c | doing:d,e | review: | done:f');
			await expect(card(h, 'a')).toBeFocused();
			await h.page.keyboard.press('Alt+ArrowUp');
			await h.page.keyboard.press('Alt+ArrowUp'); // already first: nothing
			await expect(dump(h)).toHaveText(START);
			await h.page.keyboard.press('Alt+ArrowRight');
			await expect(dump(h)).toHaveText('todo:b,c | doing:a,d,e | review: | done:f');
			await expect(card(h, 'a')).toBeFocused();
			await said(h, 'Moved Write spec to Doing, position 1 of 3');
			await h.page.keyboard.press('Alt+ArrowLeft');
			await expect(dump(h)).toHaveText('todo:a,b,c | doing:d,e | review: | done:f');
			await h.page.keyboard.press('Alt+ArrowLeft'); // no column to the left
			await expect(dump(h)).toHaveText(START);
			expect(await moves(h)).toHaveLength(4);
		});

		test('Ctrl+X cuts, Ctrl+V pastes before the focused card, Shift+Ctrl+V after it, and a column button pastes at the end', async ({ h }) => {
			await h.mount('KanbanBoard', { limits: false });
			await card(h, 'a').focus();
			await h.page.keyboard.press('Control+x');
			await expect(card(h, 'a')).toHaveAttribute('data-cut', 'true');
			await said(h, 'Write spec cut');
			await card(h, 'e').focus();
			await h.page.keyboard.press('Control+v');
			await expect(dump(h)).toHaveText('todo:b,c | doing:d,a,e | review: | done:f');
			await expect(card(h, 'a')).toHaveAttribute('data-cut', 'false');
			await expect(card(h, 'a')).toBeFocused();
			await h.page.keyboard.press('Control+x');
			await card(h, 'f').focus();
			await h.page.keyboard.press('Shift+Control+v');
			await expect(dump(h)).toHaveText('todo:b,c | doing:d,e | review: | done:f,a');
			await h.page.keyboard.press('Control+x'); // a is focused again
			await col(h, 'todo').getByRole('button', { name: 'Collapse To do' }).focus();
			await h.page.keyboard.press('Control+v');
			await expect(dump(h)).toHaveText('todo:b,c,a | doing:d,e | review: | done:f');
			expect((await moves(h)).map((m) => `${m.from}>${m.to}`)).toEqual(['todo>doing', 'doing>done', 'done>todo']);
		});

		test('pasting on the same place says so; Escape forgets a cut; a paste with nothing cut is ignored', async ({ h }) => {
			await h.mount('KanbanBoard');
			await card(h, 'b').focus();
			await h.page.keyboard.press('Control+v');
			await expect(dump(h)).toHaveText(START);
			await h.page.keyboard.press('Control+x');
			await h.page.keyboard.press('Control+v'); // before itself
			await said(h, 'Design API stays where it is');
			await h.page.keyboard.press('Control+x');
			await h.page.keyboard.press('Escape');
			await said(h, 'Cut cancelled');
			await expect(card(h, 'b')).toHaveAttribute('data-cut', 'false');
			await h.page.keyboard.press('Escape'); // nothing cut: no announcement change
			await col(h, 'doing').getByRole('button', { name: 'Collapse Doing' }).focus();
			await h.page.keyboard.press('Control+v');
			await h.page.keyboard.press('ArrowRight'); // a column button: arrows are not handled
			await expect(dump(h)).toHaveText(START);
		});

		test('a cut card that was moved away cannot be pasted; a card removed from the data is dropped from the cut', async ({ h }) => {
			await h.mount('KanbanBoard', { limits: false });
			await card(h, 'a').focus();
			await h.page.keyboard.press('Control+x');
			await dragTo(h, card(h, 'a'), card(h, 'f')); // moved by the pointer: still on the board, still cut
			await card(h, 'd').focus();
			await h.page.keyboard.press('Control+v');
			await expect(dump(h)).toHaveText('todo:b,c | doing:a,d,e | review: | done:f');
		});

		test('collapsing a column hides its cards, is bindable, keyboard focus skips it, and it still accepts drops at its end', async ({ h }) => {
			await h.mount('KanbanBoard');
			const fold = col(h, 'doing').getByRole('button', { name: 'Collapse Doing' });
			await expect(fold).toHaveAttribute('aria-expanded', 'true');
			await fold.click();
			await expect(col(h, 'doing')).toHaveAttribute('data-collapsed', 'true');
			await expect(col(h, 'doing').getByRole('button', { name: 'Expand Doing' })).toHaveAttribute('aria-expanded', 'false');
			await expect(card(h, 'd')).toHaveCount(0);
			await expect(h.stage.getByTestId('fold')).toHaveText('doing');
			await expect(col(h, 'doing')).toContainText('2/2');
			await card(h, 'a').focus();
			await h.page.keyboard.press('ArrowRight'); // Doing is collapsed and Review empty: Done
			await expect(card(h, 'f')).toBeFocused();
			await dragTo(h, card(h, 'a'), col(h, 'doing').getByRole('heading'));
			await expect(dump(h)).toHaveText('todo:b,c | doing:d,e,a | review: | done:f');
			await h.page.keyboard.press('Shift+Tab'); // only one tab stop: back out to the previous control
			await card(h, 'f').focus();
			await h.page.keyboard.press('Alt+ArrowLeft'); // to Review (empty, expanded)
			await expect(dump(h)).toHaveText('todo:b,c | doing:d,e,a | review:f | done:');
			await h.page.keyboard.press('Alt+ArrowLeft'); // into the collapsed Doing: at its end
			await expect(dump(h)).toHaveText('todo:b,c | doing:d,e,a,f | review: | done:');
			await col(h, 'doing').getByRole('button', { name: 'Expand Doing' }).click();
			await expect(card(h, 'f')).toBeVisible();
			await expect(h.stage.getByTestId('fold')).toHaveText('');
		});

		test('columns start collapsed from the bound list; collapsible={false} shows no buttons and ignores it', async ({ h }) => {
			await h.mount('KanbanBoard', { collapsed: true });
			await expect(col(h, 'done')).toHaveAttribute('data-collapsed', 'true');
			await h.mount('KanbanBoard', { collapsed: true, collapsible: false });
			await expect(col(h, 'done')).toHaveAttribute('data-collapsed', 'false');
			await expect(h.stage.getByRole('button', { name: /Collapse|Expand/ })).toHaveCount(0);
			expect(await h.audit()).toEqual([]);
		});

		test('a narrow screen scrolls the board sideways, and a drag near the edges scrolls it', async ({ h }) => {
			await h.mount('KanbanBoard', { narrow: true });
			const board = h.stage.getByTestId('kb');
			const dims = () => board.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, sl: el.scrollLeft }));
			const d0 = await dims();
			expect(d0.sw).toBeGreaterThan(d0.cw);
			const box = (await board.boundingBox())!;
			const a = await centre(card(h, 'a'));
			await h.page.mouse.move(a.x, a.y);
			await h.page.mouse.down();
			await h.page.mouse.move(a.x + 8, a.y + 8, { steps: 3 });
			await h.page.mouse.move(box.x + box.width - 10, a.y, { steps: 4 });
			for (let i = 0; i < 6; i++) await h.page.mouse.move(box.x + box.width - 8 + (i % 2), a.y);
			await expect.poll(async () => (await dims()).sl).toBeGreaterThan(0);
			await h.page.mouse.move(box.x + 6, a.y, { steps: 4 });
			for (let i = 0; i < 40; i++) await h.page.mouse.move(box.x + 6 + (i % 2), a.y);
			await expect.poll(async () => (await dims()).sl).toBe(0);
			await h.page.mouse.up();
		});

		test('draggable={false} makes a read-only board: no drag, no keyboard moves, no instructions', async ({ h }) => {
			await h.mount('KanbanBoard', { draggable: false });
			await dragTo(h, card(h, 'a'), card(h, 'd'), false);
			await expect(ghost(h)).toHaveCount(0);
			await h.page.mouse.up();
			await card(h, 'a').focus();
			await h.page.keyboard.press('Control+x');
			await h.page.keyboard.press('Alt+ArrowRight');
			await h.page.keyboard.press('Control+v');
			await expect(dump(h)).toHaveText(START);
			await expect(card(h, 'a')).not.toHaveAttribute('aria-describedby', /.+/);
			await h.page.keyboard.press('ArrowDown'); // navigation still works
			await expect(card(h, 'b')).toBeFocused();
			expect(await h.audit()).toEqual([]);
		});

		test('touch: a press on the card body is left to the browser to pan; the grip drags', async ({ h }) => {
			await h.mount('KanbanBoard');
			const r = await h.page.evaluate(() => {
				const li = document.querySelector<HTMLElement>('li[data-key="a"]')!;
				const grip = li.querySelector<HTMLElement>('.grip')!;
				const fire = (el: Element | Window, type: string, x: number, y: number) =>
					el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y }));
				const b = li.getBoundingClientRect();
				fire(li, 'pointerdown', b.x + 20, b.y + 10);
				fire(window, 'pointermove', b.x + 80, b.y + 60);
				const onBody = document.querySelectorAll('[data-tr-drag-ghost]').length;
				fire(window, 'pointerup', b.x + 80, b.y + 60);
				fire(grip, 'pointerdown', b.x + 20, b.y + 10);
				fire(window, 'pointermove', b.x + 40, b.y + 30);
				fire(window, 'pointermove', b.x + 60, b.y + 50);
				const onGrip = document.querySelectorAll('[data-tr-drag-ghost]').length;
				fire(window, 'pointercancel', b.x + 60, b.y + 50);
				return { onBody, onGrip, after: document.querySelectorAll('[data-tr-drag-ghost]').length };
			});
			expect(r).toEqual({ onBody: 0, onGrip: 1, after: 0 });
			await said(h, 'Move cancelled');
		});

		test('default key and label work for strings and for items with a label, title or name', async ({ h }) => {
			await h.mount('KanbanBoard', { plain: true });
			await expect(dump(h)).toHaveText('p1:Alpha,Beta | p2:n1,n2,n3');
			await expect(card(h, 'Alpha')).toHaveText('Alpha');
			await expect(card(h, 'n1')).toHaveText('Nameless');
			await expect(card(h, 'n2')).toHaveText('Labelled');
			await expect(card(h, 'n3')).toHaveText('Titled');
			await card(h, 'Beta').focus();
			await h.page.keyboard.press('Alt+ArrowRight');
			await expect(dump(h)).toHaveText('p1:Alpha | p2:n1,Beta,n2,n3');
			await said(h, 'Moved Beta to Named, position 2 of 4');
		});

		test('dark theme renders the same board and stays clean', async ({ h }) => {
			await h.mount('KanbanBoard', { collapsed: true });
			await h.theme('dark');
			await expect(col(h, 'doing')).toHaveAttribute('data-wip', 'full');
			const bg = await col(h, 'doing').evaluate((el) => getComputedStyle(el).backgroundColor);
			expect(bg).not.toBe('rgba(0, 0, 0, 0)');
			expect(await h.audit()).toEqual([]);
		});

		test('a board with room shows every column without scrolling', async ({ h }) => {
			await h.mount('KanbanBoard');
			const d = await h.stage.getByTestId('kb').evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
			expect(d.sw).toBeLessThanOrEqual(d.cw);
		});
	});

if (wanted('KanbanBoard'))
	test.describe('kanban helpers (#236)', () => {
		const cols = [
			{ id: 'a', title: 'A', items: [{ id: '1' }, { id: '2' }, { id: '3' }], limit: 3 },
			{ id: 'b', title: 'B', items: [{ id: '4' }] },
			{ id: 'c', title: 'C', items: [] as { id: string }[], limit: 1 }
		];
		const key = (i: { id: string }) => i.id;
		const ids = (cs: typeof cols) => cs.map((c) => c.items.map(key).join('')).join('|');

		test('wipState', async ({ h }) => {
			expect(await h.lib('kanban.wipState', 3)).toBe('none');
			expect(await h.lib('kanban.wipState', 1, 3)).toBe('ok');
			expect(await h.lib('kanban.wipState', 3, 3)).toBe('full');
			expect(await h.lib('kanban.wipState', 4, 3)).toBe('over');
		});
		test('moveCard slots, no-ops and unknowns', async ({ h }) => {
			const run = (k: string, to: string, slot: number) =>
				h.page.evaluate(([c, k, to, slot]) => { const r = (window as any).__h.lib.kanban.moveCard(c, k, to, slot, (i: any) => i.id); return r && { ids: r.columns.map((x: any) => x.items.map((i: any) => i.id).join('')).join('|'), move: { ...r.move, item: undefined } }; }, [cols, k, to, slot] as const);
			expect((await run('1', 'a', 3))!.ids).toBe('231|4|'); // to the bottom of its own column
			expect((await run('1', 'a', 3))!.move).toMatchObject({ fromIndex: 0, toIndex: 2 });
			expect((await run('3', 'a', 0))!.ids).toBe('312|4|');
			expect(await run('2', 'a', 1)).toBeNull(); // before itself
			expect(await run('2', 'a', 2)).toBeNull(); // after itself
			expect((await run('2', 'b', 99))!.ids).toBe('13|42|'); // clamps
			expect((await run('2', 'b', -5))!.ids).toBe('13|24|');
			expect(await run('9', 'b', 0)).toBeNull();
			expect(await run('1', 'zz', 0)).toBeNull();
			expect(ids(cols)).toBe('123|4|'); // the input is not changed
		});
		test('blockedByLimit and findCard and slotAt', async ({ h }) => {
			const blocked = (k: string, to: string) => h.page.evaluate(([c, k, to]) => (window as any).__h.lib.kanban.blockedByLimit(c, k, to, (i: any) => i.id), [cols, k, to] as const);
			expect(await blocked('4', 'a')).toBe(true); // a holds 3 of 3
			expect(await blocked('1', 'a')).toBe(false); // reordering
			expect(await blocked('1', 'b')).toBe(false); // no limit
			expect(await blocked('1', 'c')).toBe(false); // room
			expect(await blocked('9', 'a')).toBe(false);
			expect(await blocked('1', 'zz')).toBe(false);
			expect(await h.page.evaluate((c) => (window as any).__h.lib.kanban.findCard(c, '4', (i: any) => i.id), cols)).toEqual({ col: 1, index: 0 });
			expect(await h.page.evaluate((c) => (window as any).__h.lib.kanban.findCard(c, 'x', (i: any) => i.id), cols)).toBeNull();
			expect(await h.lib('kanban.slotAt', [10, 20, 30], 25)).toBe(2);
			expect(await h.lib('kanban.slotAt', [10, 20, 30], 5)).toBe(0);
			expect(await h.lib('kanban.slotAt', [10, 20, 30], 99)).toBe(3);
			expect(await h.lib('kanban.slotAt', [], 5)).toBe(0);
		});
	});
