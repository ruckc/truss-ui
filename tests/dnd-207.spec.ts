import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// Drag between DataTable rows and Tree nodes (a file browser "move") through the shared dnd protocol: real mouse drags,
// the cancel paths, touch, and the keyboard alternative (Ctrl+X / Ctrl+V, and a "Move to..." row menu).

const row = (h: Harness, name: string) => h.stage.locator('tbody tr', { hasText: name }).first();
const node = (h: Harness, id: string) => h.stage.locator(`li[data-id="${id}"]`);
const ghost = (h: Harness) => h.page.locator('[data-tr-drag-ghost]');
const log = (h: Harness) => h.stage.getByTestId('log');
const said = (h: Harness, text: string) => expect.poll(async () => (await h.page.locator('[role=status]').allTextContents()).join(' | ')).toContain(text);
const rootStyle = (h: Harness) => h.page.evaluate(() => ({ select: document.documentElement.style.userSelect, cursor: document.documentElement.style.cursor }));
const clean = { select: '', cursor: '' };

async function centre(l: Locator) {
	const b = (await l.boundingBox())!;
	return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
/** Press on `from`, travel to the middle of `to`; leaves the button down unless `release`. */
async function dragTo(h: Harness, from: Locator, to: Locator, release = true) {
	const a = await centre(from);
	await h.page.mouse.move(a.x, a.y);
	await h.page.mouse.down();
	await h.page.mouse.move(a.x + 8, a.y + 8, { steps: 3 });
	const b = await centre(to);
	await h.page.mouse.move(b.x, b.y, { steps: 8 });
	if (release) await h.page.mouse.up();
	return b;
}

if (wanted('Dnd'))
	test.describe('drag between DataTable rows and Tree nodes (#207)', () => {
		test('a row dropped on a tree node moves; the node shows the indicator and the drag image carries the label', async ({ h }) => {
			await h.mount('Dnd');
			const b = await dragTo(h, row(h, 'a.txt'), node(h, 'docs'), false);
			await expect(node(h, 'docs')).toHaveAttribute('data-drop', 'inside');
			await expect(ghost(h)).toHaveText('a.txt');
			await expect(row(h, 'a.txt')).toHaveAttribute('data-dragging', 'true');
			expect((await rootStyle(h)).select).toBe('none');
			await h.page.mouse.move(b.x + 400, b.y + 300, { steps: 4 }); // off any target
			await expect(h.stage.locator('[data-drop]')).toHaveCount(0);
			await h.page.mouse.move(b.x, b.y, { steps: 4 });
			await h.page.mouse.up();
			await expect(ghost(h)).toHaveCount(0);
			expect(await rootStyle(h)).toEqual(clean);
			await expect(log(h)).toHaveText('a -> docs');
			await expect(row(h, 'a.txt')).toHaveCount(0);
			expect((await h.events('move')).at(-1)!.args).toEqual([['a'], 'docs']);
			await said(h, 'Moved a.txt into "docs"');
			await expect(h.stage.locator("tbody tr[data-active=true]")).toHaveCount(0); // the drag's release did not click a row
			await expect(h.stage.getByTestId('current')).toHaveText('root');
		});

		test('dragging a checked row moves every checked row, labelled "2 items"', async ({ h }) => {
			await h.mount('Dnd');
			await row(h, 'a.txt').getByRole('checkbox').check();
			await row(h, 'b.txt').getByRole('checkbox').check();
			await dragTo(h, row(h, 'a.txt'), node(h, 'media'), false).then(() => expect(ghost(h)).toHaveText('2 items'));
			await h.page.mouse.up();
			// media refuses external payloads (canDropExternal), so nothing moved
			await expect(log(h)).toHaveText('');
			await dragTo(h, row(h, 'a.txt'), node(h, 'docs'), false);
			await expect(ghost(h)).toHaveText('2 items');
			await h.page.mouse.up();
			await expect(log(h)).toHaveText('a,b -> docs');
			await expect(row(h, 'a.txt')).toHaveCount(0);
			await expect(row(h, 'b.txt')).toHaveCount(0);
		});

		test('dragging an unchecked row moves only that row, even with others checked', async ({ h }) => {
			await h.mount('Dnd');
			await row(h, 'a.txt').getByRole('checkbox').check();
			await dragTo(h, row(h, 'b.txt'), node(h, 'docs'));
			await expect(log(h)).toHaveText('b -> docs');
		});

		test('a tree node dropped on a folder row moves; a file row and a descendant are not targets', async ({ h }) => {
			await h.mount('Dnd');
			await dragTo(h, node(h, 'media'), row(h, 'a.txt'), false);
			await expect(h.stage.locator('tr[data-drop]')).toHaveCount(0); // a file row is not a folder
			await h.page.mouse.up();
			await expect(log(h)).toHaveText('');
			await dragTo(h, node(h, 'media'), row(h, 'docs'), false);
			await expect(row(h, 'docs')).toHaveAttribute('data-drop', 'inside');
			await expect(ghost(h)).toHaveText('media');
			await h.page.mouse.up();
			await expect(log(h)).toHaveText('media -> docs');
			await expect(row(h, 'media')).toHaveCount(0);
			await expect(node(h, 'media')).toHaveCount(1); // now under docs
		});

		test('a folder row cannot be dropped on itself, and a row can go to another folder row', async ({ h }) => {
			await h.mount('Dnd');
			await dragTo(h, row(h, 'docs'), row(h, 'docs'), false);
			await expect(h.stage.locator('tr[data-drop]')).toHaveCount(0);
			await h.page.mouse.up();
			await expect(log(h)).toHaveText('');
			await dragTo(h, row(h, 'a.txt'), row(h, 'media'));
			await expect(log(h)).toHaveText('a -> media');
		});

		test('a tree node still moves within the tree, and the tree vetoes keep working', async ({ h }) => {
			await h.mount('Dnd');
			await dragTo(h, node(h, 'media'), node(h, 'docs'));
			await expect(log(h)).toHaveText('media -> docs');
			await dragTo(h, node(h, 'deep'), node(h, 'deep'), false); // its own target
			await expect(h.stage.locator('li[data-drop]')).toHaveCount(0);
			await h.page.mouse.up();
		});

		test('canDropExternal and canDropOnRow veto the indicator and the drop', async ({ h }) => {
			await h.mount('Dnd');
			await dragTo(h, row(h, 'a.txt'), node(h, 'media'), false);
			await expect(h.stage.locator('[data-drop]')).toHaveCount(0);
			await h.page.mouse.up();
			await expect(log(h)).toHaveText('');
			await expect(row(h, 'a.txt')).toHaveCount(1);
		});

		test('dragRows returning null starts no drag: the press stays a click', async ({ h }) => {
			await h.mount('Dnd');
			await dragTo(h, row(h, 'c.txt'), node(h, 'docs'), false);
			await expect(ghost(h)).toHaveCount(0);
			await h.page.mouse.up();
			await expect(log(h)).toHaveText('');
			expect(await rootStyle(h)).toEqual(clean);
			await row(h, 'c.txt').click();
			await expect(row(h, 'c.txt')).toHaveAttribute('data-active', 'true');
		});

		test('a plain click on a row still selects it (below the drag threshold)', async ({ h }) => {
			await h.mount('Dnd');
			await row(h, 'a.txt').click();
			await expect(row(h, 'a.txt')).toHaveAttribute('data-active', 'true');
			const a = await centre(row(h, 'b.txt'));
			await h.page.mouse.move(a.x, a.y);
			await h.page.mouse.down();
			await h.page.mouse.move(a.x + 2, a.y + 1);
			await h.page.mouse.up();
			await expect(ghost(h)).toHaveCount(0);
			await expect(row(h, 'b.txt')).toHaveAttribute('data-active', 'true');
		});

		test('a custom payload type is what the other component receives', async ({ h }) => {
			await h.mount('Dnd', { customPayload: true });
			await dragTo(h, row(h, 'a.txt'), node(h, 'docs'));
			await expect(log(h)).toHaveText('a -> docs');
		});

		test('a table without ondroprow is not a drop target, a tree without a table still works', async ({ h }) => {
			await h.mount('Dnd', { rowDrop: false });
			await dragTo(h, node(h, 'media'), row(h, 'docs'), false);
			await expect(h.stage.locator('tr[data-drop]')).toHaveCount(0);
			await h.page.mouse.up();
			await h.mount('Dnd', { table: false });
			await expect(node(h, 'docs')).toBeVisible();
		});

		test.describe('cancel paths', () => {
			async function midDrag(h: Harness) {
				await h.mount('Dnd');
				const b = await dragTo(h, row(h, 'a.txt'), node(h, 'docs'), false);
				await expect(node(h, 'docs')).toHaveAttribute('data-drop', 'inside');
				return b;
			}
			const settled = async (h: Harness, b: { x: number; y: number }) => {
				await expect(ghost(h)).toHaveCount(0);
				await expect(h.stage.locator('[data-drop]')).toHaveCount(0);
				await expect(h.stage.locator('[data-dragging]')).toHaveCount(0);
				expect(await rootStyle(h)).toEqual(clean);
				await h.page.mouse.move(b.x + 5, b.y + 5, { steps: 3 });
				await h.page.mouse.up();
				await expect(log(h)).toHaveText('');
				await expect(row(h, 'a.txt')).toHaveCount(1);
				await expect(row(h, 'a.txt')).not.toHaveAttribute('data-active', 'true'); // the release did not click the row
			};

			test('Escape cancels, announces, and the release afterwards selects nothing', async ({ h }) => {
				const b = await midDrag(h);
				await h.page.keyboard.press('Escape');
				await said(h, 'Move cancelled');
				await settled(h, b);
			});

			test('pointercancel cancels', async ({ h }) => {
				const b = await midDrag(h);
				await h.page.evaluate(() => {
					const el = [...document.querySelectorAll('*')].find((e) => e.hasPointerCapture(1)) ?? document.body;
					el.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', bubbles: true }));
				});
				await settled(h, b);
			});

			test('a lost pointer capture cancels', async ({ h }) => {
				const b = await midDrag(h);
				await h.page.evaluate(() => [...document.querySelectorAll('*')].find((e) => e.hasPointerCapture(1))?.releasePointerCapture(1));
				await h.page.mouse.move(b.x + 1, b.y); // the browser delivers the lost capture with the next pointer event
				await settled(h, b);
			});

			test('a right-button press starts nothing', async ({ h }) => {
				await h.mount('Dnd');
				const a = await centre(row(h, 'a.txt'));
				await h.page.mouse.move(a.x, a.y);
				await h.page.mouse.down({ button: 'right' });
				const b = await centre(node(h, 'docs'));
				await h.page.mouse.move(b.x, b.y, { steps: 6 });
				await expect(ghost(h)).toHaveCount(0);
				await h.page.mouse.up({ button: 'right' });
				await expect(log(h)).toHaveText('');
			});

			test('unmounting mid-drag removes the ghost and restores the document', async ({ h }) => {
				await midDrag(h);
				await h.clear();
				await expect(ghost(h)).toHaveCount(0);
				expect(await rootStyle(h)).toEqual(clean);
				await h.page.mouse.move(50, 50, { steps: 3 });
				await h.page.mouse.up();
				expect(await rootStyle(h)).toEqual(clean);
			});
		});

		test('touch: rows keep native scrolling, so a pan cancels the drag cleanly and drops nothing; a tap still selects', async ({ h }) => {
			await h.mount('Dnd');
			const a = await centre(row(h, 'a.txt')), b = await centre(node(h, 'docs'));
			const cdp = await h.page.context().newCDPSession(h.page);
			const t = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', x?: number, y?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: y!, id: 1 }] });
			await t('touchStart', a.x, a.y);
			await t('touchMove', a.x + 10, a.y);
			await t('touchMove', b.x, b.y);
			await t('touchCancel'); // what the browser sends when it takes the gesture over to scroll
			await expect(ghost(h)).toHaveCount(0);
			await expect.poll(() => rootStyle(h)).toEqual(clean);
			await expect(h.stage.locator('[data-drop], [data-dragging]')).toHaveCount(0);
			await expect(log(h)).toHaveText('');
			await t('touchStart', a.x, a.y);
			await t('touchEnd');
			await expect(row(h, 'a.txt')).toHaveAttribute('data-active', 'true');
			await cdp.detach();
		});

		test.describe('keyboard alternative', () => {
			test('Ctrl+X on a row, Ctrl+V on a tree node moves it, with announcements', async ({ h }) => {
				await h.mount('Dnd');
				await row(h, 'a.txt').focus();
				await h.page.keyboard.press('Control+x');
				await expect(row(h, 'a.txt')).toHaveAttribute('data-dragging', 'true');
				await said(h, 'a.txt cut');
				await node(h, 'docs').focus();
				await h.page.keyboard.press('Control+v');
				await expect(log(h)).toHaveText('a -> docs');
				await said(h, 'Moved a.txt into "docs"');
				await expect(row(h, 'a.txt')).toHaveCount(0);
				await node(h, 'media').focus();
				await h.page.keyboard.press('Control+v'); // the clipboard is spent
				await expect(log(h)).toHaveText('a -> docs');
			});

			test('Ctrl+X on a tree node, Ctrl+V on a folder row moves it', async ({ h }) => {
				await h.mount('Dnd');
				await node(h, 'media').focus();
				await h.page.keyboard.press('Control+x');
				await expect(node(h, 'media')).toHaveAttribute('data-cut', 'true');
				await row(h, 'a.txt').focus();
				await h.page.keyboard.press('Control+v'); // not a folder
				await said(h, 'Cannot move media here');
				await expect(log(h)).toHaveText('');
				await row(h, 'docs').focus();
				await h.page.keyboard.press('Control+v');
				await expect(log(h)).toHaveText('media -> docs');
				await expect(node(h, 'media')).not.toHaveAttribute('data-cut');
			});

			test('Ctrl+X on a checked row cuts every checked row; pasting on a vetoed node says so; Escape forgets the cut', async ({ h }) => {
				await h.mount('Dnd');
				await row(h, 'a.txt').getByRole('checkbox').check();
				await row(h, 'b.txt').getByRole('checkbox').check();
				await row(h, 'b.txt').focus();
				await h.page.keyboard.press('Control+x');
				await said(h, '2 items cut');
				await node(h, 'media').focus();
				await h.page.keyboard.press('Control+v');
				await said(h, 'Cannot move 2 items here');
				await expect(log(h)).toHaveText('');
				await row(h, 'docs').focus();
				await h.page.keyboard.press('Escape');
				await said(h, 'Cut cancelled');
				await expect(h.stage.locator('tr[data-dragging]')).toHaveCount(0);
				await h.page.keyboard.press('Control+v');
				await expect(log(h)).toHaveText('');
			});

			test('a row cannot be pasted onto itself, and a vetoed row is not cut', async ({ h }) => {
				await h.mount('Dnd');
				await row(h, 'docs').focus();
				await h.page.keyboard.press('Control+x');
				await h.page.keyboard.press('Control+v'); // onto itself
				await expect(log(h)).toHaveText('');
				await h.page.keyboard.press('Escape');
				await row(h, 'c.txt').focus();
				await h.page.keyboard.press('Control+x'); // dragRows vetoes it
				await expect(h.stage.locator('tr[data-dragging]')).toHaveCount(0);
			});

			test('a cut row pastes onto another folder row; Ctrl+V with nothing cut is a no-op', async ({ h }) => {
				await h.mount('Dnd');
				await row(h, 'docs').focus();
				await h.page.keyboard.press('Control+v');
				await row(h, 'a.txt').focus();
				await h.page.keyboard.press('Control+x');
				await row(h, 'media').focus();
				await h.page.keyboard.press('Control+v');
				await expect(log(h)).toHaveText('a -> media');
				await row(h, 'a.txt').count().then((n) => expect(n).toBe(0));
			});

			test('a "Move to..." row menu entry is the app-supplied alternative', async ({ h }) => {
				await h.mount('Dnd', { menu: true });
				await row(h, 'b.txt').click({ button: 'right' });
				await h.page.getByRole('menuitem', { name: 'Move to…' }).click();
				await h.page.getByRole('menuitem', { name: 'media' }).click();
				await expect(log(h)).toHaveText('b -> media');
			});
		});
	});
