import { test, expect } from './fixtures';

// #121: Escape closes only the topmost layer, also inside a docked Drawer, the Shell's bottom sheet and (#386) its docked aside with asideCloseOnEscape.
const PHONE = { width: 375, height: 700 };
const state = (h: any) => h.stage.getByTestId('open-state');
const sheetOf = (h: any) => h.stage.locator('aside.tr-drawer, aside.as');
const esc = (h: any) => h.page.keyboard.press('Escape');

async function mountIt(h: any, host: string, kind: string) {
	await h.page.setViewportSize(host === 'aside' ? { width: 1200, height: 700 } : PHONE);
	await h.mount('LayerSheet', { host, kind });
	await expect(sheetOf(h)).toBeVisible();
	await expect(state(h)).toHaveText('true');
	// the sheet slides open: wait until it stops moving, or a click aimed inside it can land where it no longer is
	let last = '';
	await expect.poll(async () => {
		const b = JSON.stringify(await sheetOf(h).boundingBox());
		const settled = b === last;
		last = b;
		return settled;
	}, { intervals: [50] }).toBe(true);
}

/** After the layer closed: the sheet is still open; with focus inside it a second Escape closes it. */
async function thenSheet(h: any) {
	await expect(state(h)).toHaveText('true');
	await expect(sheetOf(h)).toBeVisible();
	await h.stage.getByRole('button', { name: 'Close drawer' }).focus();
	await esc(h);
	await expect(state(h)).toHaveText('false');
}

for (const host of ['shell', 'drawer', 'aside']) {
	test.describe(`Escape closes one layer at a time in a ${{ shell: 'Shell sheet', drawer: 'docked Drawer', aside: 'docked Shell aside' }[host]}`, () => {
		test('ToolCall details dialog', async ({ h }) => {
			await mountIt(h, host, 'tool');
			const chip = h.stage.locator('button.chip').first();
			await chip.click();
			const d = h.stage.locator('[data-testid="tool-dialog"]');
			await expect(d).toBeVisible();
			await esc(h);
			await expect(d).toBeHidden();
			await expect(chip).toBeFocused();
			await h.settle(150);
			await thenSheet(h);
		});

		test('Select listbox', async ({ h }) => {
			await mountIt(h, host, 'select');
			await h.stage.getByRole('combobox').click();
			const list = h.page.locator('.popover');
			await expect(list).toBeVisible();
			await esc(h);
			await expect(list).toBeHidden();
			await h.settle(100);
			await thenSheet(h);
		});

		test('Popover with a Menu', async ({ h }) => {
			await mountIt(h, host, 'menu');
			await h.stage.getByRole('button', { name: 'Actions' }).click();
			const menu = h.page.getByRole('menu', { name: 'Actions menu' });
			await expect(menu).toBeVisible();
			await expect(menu.getByRole('menuitem').first()).toBeFocused();
			await esc(h);
			await expect(menu).toBeHidden();
			await h.settle(100);
			await thenSheet(h);
		});

		test('ContextMenu', async ({ h }) => {
			await mountIt(h, host, 'context');
			const menu = h.page.getByRole('menu', { name: 'Context menu' });
			// ContextMenu closes on any window scroll/blur; on a loaded machine a late layout event can close it straight
			// after opening, which is not what this test is about, so open it until it stays open
			await expect(async () => {
				await h.stage.getByTestId('ctx-target').click({ button: 'right' });
				await expect(menu).toBeVisible({ timeout: 1000 });
			}).toPass({ timeout: 10_000 });
			await esc(h);
			await expect(menu).toBeHidden();
			await h.settle(100);
			await thenSheet(h);
		});

		test('Tooltip', async ({ h }) => {
			await mountIt(h, host, 'tooltip');
			await h.stage.getByRole('button', { name: 'Hover me' }).focus();
			const tip = h.page.getByRole('tooltip');
			await expect(tip).toBeVisible();
			await esc(h);
			await expect(tip).toBeHidden();
			await h.settle(100);
			await thenSheet(h);
		});

		test('Button shortcut tooltip', async ({ h }) => {
			await mountIt(h, host, 'button-tip');
			await h.stage.getByRole('button', { name: 'Info' }).focus();
			const tip = h.page.getByRole('tooltip');
			await expect(tip).toBeVisible();
			await esc(h);
			await expect(tip).toBeHidden();
			await h.settle(100);
			await thenSheet(h);
		});

		test('a table cell: Escape goes to its row first', async ({ h }) => {
			await mountIt(h, host, 'table');
			const cell = h.stage.locator('td[data-ci="0"]').first();
			await cell.focus();
			await esc(h);
			await expect(h.stage.locator('tbody tr').first()).toBeFocused();
			await h.settle(100);
			await expect(state(h)).toHaveText('true');
			await esc(h); // the row has nothing to cancel
			await expect(state(h)).toHaveText('false');
		});

		test('a cut card or tree node: Escape forgets the cut first', async ({ h }) => {
			for (const [kind, target] of [['kanban', 'li[data-key="x"]'], ['tree', '[role="treeitem"]']]) {
				await mountIt(h, host, kind);
				await h.stage.locator(target).first().focus();
				await h.page.keyboard.press('Control+x');
				await esc(h);
				await h.settle(100);
				await expect(state(h), kind).toHaveText('true');
				await esc(h);
				await expect(state(h), kind).toHaveText('false');
			}
		});

		test('a pointer drag (a card, a grid tile): Escape cancels the drag first', async ({ h }) => {
			for (const [kind, target] of [['kanban', 'li[data-key="x"]'], ['grid', '[data-testid="tile"]']]) {
				await mountIt(h, host, kind);
				const el = h.stage.locator(target).first();
				await el.hover();
				const b = (await el.boundingBox())!;
				await h.page.mouse.down();
				await h.page.mouse.move(b.x + b.width / 2 + 40, b.y + b.height / 2 + 30, { steps: 5 });
				await esc(h);
				await h.settle(100);
				await expect(state(h), kind).toHaveText('true');
				await h.page.mouse.up();
				await thenSheet(h);
			}
		});

		test('Dialog, then a Popover inside it, then the sheet', async ({ h }) => {
			await mountIt(h, host, 'nested');
			await h.stage.getByRole('button', { name: 'Open dialog' }).click();
			const d = h.page.getByRole('dialog', { name: 'Inner dialog' });
			await expect(d).toBeVisible();
			await d.getByRole('button', { name: 'Inner popover' }).click();
			const body = h.page.getByTestId('nested-pop');
			await expect(body).toBeVisible();
			await esc(h);
			await expect(body).toBeHidden();
			await expect(d).toBeVisible();
			await expect(state(h)).toHaveText('true');
			await esc(h);
			await expect(d).toBeHidden();
			await h.settle(150);
			await thenSheet(h);
		});
	});
}

test('Escape with focus on a closed Select closes the sheet', async ({ h }) => {
	await mountIt(h, 'shell', 'select');
	await h.stage.getByRole('combobox').focus();
	await esc(h);
	await expect(state(h)).toHaveText('false');
});

test('closeOnEscape=false keeps a docked drawer open; other keys are ignored', async ({ h }) => {
	await h.mount('Drawer', { position: 'right', size: 'md', footer: false }, { props: { modal: false, closeOnEscape: false } });
	await h.stage.getByRole('button', { name: 'Close drawer' }).focus();
	await esc(h);
	await h.page.keyboard.press('a');
	await expect(h.page.locator('aside.tr-drawer')).toHaveAttribute('data-open', 'true');
});

test('an Escape stopped on its way does not close the drawer on the next key', async ({ h }) => {
	await mountIt(h, 'drawer', 'select');
	await h.page.evaluate(() => {
		document.querySelector('aside.tr-drawer')!.parentElement!.addEventListener('keydown', (e) => {
			if ((e as KeyboardEvent).key === 'Escape') e.stopImmediatePropagation();
		});
		window.addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Escape') (window as any).__sawWindow = true; }, true);
	});
	await h.stage.getByRole('button', { name: 'Close drawer' }).focus();
	await esc(h);
	await h.page.keyboard.press('Tab');
	await expect(state(h)).toHaveText('true');
});

test('a modal dialog elsewhere in the page does not swallow Escape for a drawer that is not inside it', async ({ h }) => {
	await mountIt(h, 'drawer', 'tool');
	await h.stage.getByRole('button', { name: 'Close drawer' }).focus();
	await esc(h);
	await expect(state(h)).toHaveText('false');
});

test('nested docked drawers: Escape closes only the inner one', async ({ h }) => {
	await h.mount('LayerSheet', { host: 'nested', kind: 'select' });
	await h.stage.getByRole('combobox').focus();
	await esc(h);
	await expect(state(h)).toHaveText('false');
	await expect(h.stage.getByTestId('outer-state')).toHaveText('true');
});

test('a ChipGroup description tooltip closes first, then the sheet', async ({ h }) => {
	await mountIt(h, 'shell', 'chips');
	await h.stage.getByRole('button', { name: 'Alpha' }).focus();
	const tip = h.page.getByRole('tooltip');
	await expect(tip).toBeVisible();
	await esc(h);
	await expect(tip).toBeHidden();
	await h.settle(100);
	await expect(state(h)).toHaveText('true');
	await esc(h);
	await expect(state(h)).toHaveText('false');
});

test('an Escape from inside an unrelated data-tr-popover surface does not close the drawer', async ({ h }) => {
	await mountIt(h, 'drawer', 'surface');
	await h.stage.getByTestId('surface').focus();
	await esc(h);
	await h.settle(100);
	await expect(state(h)).toHaveText('true');
});

test('Escape inside a modal dialog that wraps a docked drawer closes the dialog, not the drawer', async ({ h }) => {
	await h.mount('LayerSheet', { host: 'indialog', kind: 'surface' });
	await expect(h.page.getByRole('dialog', { name: 'Around' })).toBeVisible();
	await h.page.getByRole('button', { name: 'Close drawer' }).focus();
	await esc(h);
	await expect(h.page.getByRole('dialog', { name: 'Around' })).toBeHidden();
	await expect(state(h)).toHaveText('true');
});
