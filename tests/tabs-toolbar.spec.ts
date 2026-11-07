import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

// ───────────────────────────── Toolbar
if (wanted('Toolbar'))
	test.describe('Toolbar', () => {
		for (const [i, c] of sample('Toolbar').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Toolbar', c);
				const vertical = c.orientation === 'vertical';
				const bar = h.stage.getByRole('toolbar', { name: 'Formatting' });
				await expect(bar).toHaveAttribute('aria-orientation', c.orientation as string);
				await expect(bar.getByRole('separator')).toHaveCount(1);
				await expect(bar.getByRole('separator')).toHaveAttribute('aria-orientation', vertical ? 'horizontal' : 'vertical');
				const next = vertical ? 'ArrowDown' : 'ArrowRight';
				const prev = vertical ? 'ArrowUp' : 'ArrowLeft';

				// the whole bar is a single tab stop
				const stops = bar.locator('[tabindex="0"], button:not([tabindex="-1"]):not(:disabled), input:not([tabindex="-1"])');
				await expect(stops).toHaveCount(1);
				await h.stage.getByRole('button', { name: 'Before', exact: true }).focus();
				await h.page.keyboard.press('Tab');
				await expect(bar.getByRole('button', { name: 'Cut' })).toBeFocused();
				await h.page.keyboard.press('Tab');
				await expect(h.stage.getByRole('button', { name: 'After', exact: true })).toBeFocused();
				await h.page.keyboard.press('Shift+Tab');
				await expect(bar.getByRole('button', { name: 'Cut' })).toBeFocused(); // the roving stop is remembered

				// arrows move, skipping a disabled item
				await h.page.keyboard.press(next);
				if (c.disabledItem) {
					await expect(bar.getByRole('button', { name: 'Copy' })).toBeDisabled();
					await expect(bar.getByRole('button', { name: 'Cut' })).not.toBeFocused();
				} else await expect(bar.getByRole('button', { name: 'Copy' })).toBeFocused();
				await h.page.keyboard.press('End');
				await expect(bar.getByRole('button', { name: 'Paste' })).toBeFocused();
				await h.page.keyboard.press(next); // wraps
				await expect(bar.getByRole('button', { name: 'Cut' })).toBeFocused();
				await h.page.keyboard.press(prev);
				await expect(bar.getByRole('button', { name: 'Paste' })).toBeFocused();
				await h.page.keyboard.press('Home');
				await expect(bar.getByRole('button', { name: 'Cut' })).toBeFocused();
				// still one tab stop after moving
				await h.page.keyboard.press('End');
				await h.page.keyboard.press('Tab');
				await expect(h.stage.getByRole('button', { name: 'After', exact: true })).toBeFocused();
				// the cross-axis arrow is not ours
				await bar.getByRole('button', { name: 'Cut' }).focus();
				await h.page.keyboard.press(vertical ? 'ArrowRight' : 'ArrowDown');
				await expect(bar.getByRole('button', { name: 'Cut' })).toBeFocused();

				// items stay activatable
				await bar.getByRole('button', { name: 'Paste' }).click();
				expect((await h.events('click')).map((e) => e.args[0])).toContain('paste');

				if (c.input) {
					const find = bar.getByRole('textbox', { name: 'Find' });
					await find.focus();
					await find.press('End');
					await h.page.keyboard.press('ArrowLeft'); // caret moves inside the text, focus stays
					await expect(find).toBeFocused();
					await h.page.keyboard.press('Home');
					await expect(find).toBeFocused();
					await h.page.keyboard.type('X');
					await expect(find).toHaveValue('Xhello');
				}
				if (c.segmented) {
					// the segmented control keeps its own arrows; the toolbar treats it as one item
					const edit = bar.getByRole('radio', { name: 'Edit' });
					await edit.focus();
					await h.page.keyboard.press(next === 'ArrowRight' ? 'ArrowRight' : 'ArrowDown');
					await expect(bar.getByRole('radio', { name: 'Preview' })).toBeFocused();
					expect(await bar.locator('[tabindex="0"]').count()).toBeGreaterThanOrEqual(1);
				}
			});
		}
	});

// ───────────────────────────── Tabs: document variant
if (wanted('Tabs'))
	test.describe('Tabs document variant', () => {
		const doc = { variant: 'document', count: 4, closable: true, dirty: true, disabledTab: false, icons: false, value: 'none' };
		const order = (h: any) => h.stage.locator('[role="tab"]').evaluateAll((els: HTMLElement[]) => els.map((e) => e.dataset.id));
		const closed = async (h: any) => (await h.events('close')).map((e: any) => e.args[0]);

		test('structure: close buttons are siblings of the tabs, dirty is in the name', async ({ h }) => {
			await h.mount('Tabs', doc);
			await expect(h.stage.locator('[role="tab"] button')).toHaveCount(0);
			await expect(h.stage.getByRole('button', { name: 'Close Tab B' })).toHaveAttribute('tabindex', '-1');
			await expect(h.stage.getByRole('tab', { name: /Tab A.*unsaved changes/ })).toHaveCount(1);
			await expect(h.stage.getByRole('tab', { name: 'Tab B', exact: true })).toHaveCount(1);
			await expect(h.stage.getByRole('tab', { selected: true })).toHaveAttribute('data-id', 'a');
		});

		test('closes via button, middle-click, Delete and Ctrl+W', async ({ h }) => {
			await h.mount('Tabs', doc);
			await h.stage.getByRole('button', { name: 'Close Tab D' }).click();
			expect(await closed(h)).toEqual(['d']);
			await expect(h.stage.getByRole('tab')).toHaveCount(3);
			await h.stage.getByRole('tab', { name: 'Tab C' }).click({ button: 'middle' });
			expect(await closed(h)).toEqual(['d', 'c']);
			await h.stage.getByRole('tab', { name: 'Tab B', exact: true }).focus();
			await h.page.keyboard.press('Delete');
			expect(await closed(h)).toEqual(['d', 'c', 'b']);
			await expect(h.stage.getByRole('tab', { name: /Tab A/ })).toBeFocused(); // focus moves to the neighbour
			await h.page.keyboard.press('Control+w');
			expect(await closed(h)).toEqual(['d', 'c', 'b', 'a']);
		});

		test('tabs that are not closable ignore close gestures', async ({ h }) => {
			await h.mount('Tabs', { ...doc, closable: false });
			await expect(h.stage.getByRole('button', { name: /^Close/ })).toHaveCount(0);
			await h.stage.getByRole('tab', { name: 'Tab B', exact: true }).focus();
			await h.page.keyboard.press('Delete');
			await h.stage.getByRole('tab', { name: 'Tab B', exact: true }).click({ button: 'middle' });
			expect(await closed(h)).toHaveLength(0);
		});

		test('keyboard reordering with a live announcement', async ({ h }) => {
			await h.mount('Tabs', doc);
			await h.stage.getByRole('tab', { name: /Tab A/ }).focus();
			await h.page.keyboard.press('Control+Shift+ArrowRight');
			expect(await order(h)).toEqual(['b', 'a', 'c', 'd']);
			expect((await h.events('reorder'))[0].args[0]).toEqual(['b', 'a', 'c', 'd']);
			await expect(h.stage.getByRole('status')).toHaveText('Tab A, moved to position 2 of 4');
			await expect(h.stage.getByRole('tab', { name: /Tab A/ })).toBeFocused();
			await h.page.keyboard.press('Control+Shift+End');
			expect(await order(h)).toEqual(['b', 'c', 'd', 'a']);
			await h.page.keyboard.press('Control+Shift+ArrowRight'); // already last: nothing happens
			expect(await h.events('reorder')).toHaveLength(2);
			await h.page.keyboard.press('Control+Shift+Home');
			expect(await order(h)).toEqual(['a', 'b', 'c', 'd']);
		});

		test('pointer drag reorders; a plain click still selects', async ({ h }) => {
			await h.mount('Tabs', doc);
			const a = await h.stage.getByRole('tab', { name: /Tab A/ }).boundingBox();
			const c = await h.stage.getByRole('tab', { name: 'Tab C' }).boundingBox();
			await h.page.mouse.move(a!.x + 10, a!.y + 10);
			await h.page.mouse.down();
			await h.page.mouse.move(c!.x + c!.width - 4, c!.y + 10, { steps: 8 });
			await h.page.mouse.up();
			expect(await order(h)).toEqual(['b', 'c', 'a', 'd']);
			expect((await h.events('reorder')).at(-1)!.args[0]).toEqual(['b', 'c', 'a', 'd']);
			await h.stage.getByRole('tab', { name: 'Tab D' }).click();
			expect(await h.val('value')).toBe('d');
			expect(await h.events('reorder')).toHaveLength(1);
		});

		test('context menu: close, close others, close to the right', async ({ h }) => {
			await h.mount('Tabs', doc);
			await h.stage.getByRole('tab', { name: 'Tab B', exact: true }).click({ button: 'right' });
			await h.page.getByRole('menuitem', { name: 'Close to the right' }).click();
			expect(await closed(h)).toEqual(['c', 'd']);
			await h.stage.getByRole('tab', { name: 'Tab B', exact: true }).click({ button: 'right' });
			await h.page.getByRole('menuitem', { name: 'Close others' }).click();
			expect(await closed(h)).toEqual(['c', 'd', 'a']);
			await h.stage.getByRole('tab', { name: 'Tab B', exact: true }).click({ button: 'right' });
			await expect(h.page.getByRole('menuitem', { name: 'Close others' })).toBeDisabled();
			await h.page.getByRole('menuitem', { name: 'Close', exact: true }).click();
			expect(await closed(h)).toEqual(['c', 'd', 'a', 'b']);
		});

		test('overflow: scroll buttons and an all-tabs menu appear only when needed', async ({ h }) => {
			await h.mount('Tabs', doc);
			await expect(h.stage.getByRole('button', { name: 'All tabs' })).toHaveCount(0);
			await expect(h.stage.getByRole('button', { name: 'Scroll tabs right' })).toHaveCount(0);
			await h.page.evaluate(() => { document.getElementById('stage')!.style.width = '260px'; });
			const right = h.stage.getByRole('button', { name: 'Scroll tabs right' });
			await expect(right).toBeEnabled();
			await expect(h.stage.getByRole('button', { name: 'Scroll tabs left' })).toBeDisabled();
			await right.click();
			await expect(h.stage.getByRole('button', { name: 'Scroll tabs left' })).toBeEnabled();
			await h.stage.getByRole('button', { name: 'All tabs' }).click();
			await h.page.getByRole('menuitem', { name: 'Tab D' }).click();
			expect(await h.val('value')).toBe('d');
			await expect(h.stage.getByRole('tab', { name: 'Tab D' })).toBeInViewport();
		});

		test('href tabs render links', async ({ h }) => {
			await h.mount('Tabs', { ...doc, href: true });
			const tab = h.stage.getByRole('tab', { name: 'Tab B', exact: true });
			expect(await tab.evaluate((e) => e.tagName)).toBe('A');
			await expect(tab).toHaveAttribute('href', '#tab-b');
			await tab.focus();
			await h.page.keyboard.press('ArrowRight'); // moves focus without following the link
			await expect(h.stage.getByRole('tab', { name: 'Tab C' })).toBeFocused();
			await expect(h.stage.locator('[role="tab"] button')).toHaveCount(0);
		});
	});
