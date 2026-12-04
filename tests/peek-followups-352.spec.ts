import { test, expect } from './fixtures';
import type { Harness } from './fixtures';

// #352: follow-ups to the sidebar hover peek (#347): the overlay opens at the rail's scroll, Escape closes only the topmost layer
// inside it, and an HTML5 drag from it closes it without a reopen under the stale pointer.

const HOSTS = {
	sidebar: { rail: 'nav.sb:not(.peek)', overlay: 'nav.sb.peek', scroll: '[data-peek-scroll]' },
	shell: { rail: 'div.sb', overlay: 'div.peek', scroll: '[data-peek-scroll]' }
} as const;

/** Rest the pointer on the rail. */
async function hoverRail(h: Harness, sel: string) {
	const b = (await h.stage.locator(sel).first().boundingBox())!;
	await h.page.mouse.move(b.x + b.width / 2, b.y + Math.min(200, b.height / 2));
}

/** y of every item (by data-peek-id) inside `sel`. */
const itemYs = (h: Harness, sel: string) =>
	h.stage.locator(sel).first().evaluate((root) => Object.fromEntries([...root.querySelectorAll('[data-peek-id]')].map((e) => [e.getAttribute('data-peek-id'), e.getBoundingClientRect().y])) as Record<string, number>);

test.describe('#352 peek follow-ups', () => {
	test.afterEach(async ({ h }) => {
		await h.page.mouse.move(1090, 890);
	});

	for (const [name, combo] of [['Sidebar', { host: 'sidebar' }], ['Shell + Sidebar', { host: 'shell', content: 'items' }], ['Shell + custom data-peek-scroll', { host: 'shell', content: 'custom' }]] as const) {
		test(`scroll: the overlay opens at the rail's scroll, rows over rows; the rail takes the overlay's on close (${name})`, async ({ h }) => {
			const sel = HOSTS[combo.host];
			await h.mount('PeekFollowups', combo);
			const railScroll = h.stage.locator(`${sel.rail} ${sel.scroll}`).first();
			const max = await railScroll.evaluate((e) => e.scrollHeight - e.clientHeight);
			expect(max).toBeGreaterThan(500);
			await railScroll.evaluate((e) => (e.scrollTop = 300));
			await hoverRail(h, sel.rail);
			const overlay = h.stage.locator(sel.overlay);
			await expect(overlay).toBeVisible();
			const overlayScroll = overlay.locator(sel.scroll).first();
			expect(await overlayScroll.evaluate((e) => e.scrollTop)).toBe(300);
			const rail = await itemYs(h, sel.rail);
			const over = await itemYs(h, sel.overlay);
			expect(Object.keys(over).length).toBeGreaterThanOrEqual(40);
			for (const [id, y] of Object.entries(over)) expect(Math.abs(y - rail[id]), id).toBeLessThanOrEqual(0.5);
			// scroll the overlay, leave: the rail follows
			await overlayScroll.evaluate((e) => (e.scrollTop = 500));
			await h.page.mouse.move(900, 300);
			await expect(overlay).toHaveCount(0);
			expect(await railScroll.evaluate((e) => e.scrollTop)).toBe(500);
		});
	}

	test('Escape: a ConfirmPopover, a MenuButton menu, a Select list and a Tooltip inside the peek close first; the next Escape closes the peek', async ({ h }) => {
		await h.mount('PeekFollowups', { host: 'shell', content: 'layers' }, { props: { peekDelays: { open: 40, close: 5000 } } });
		const overlay = h.stage.locator('div.peek');
		await hoverRail(h, 'div.sb');
		await expect(overlay).toBeVisible();

		// ConfirmPopover (a fixed Popover listening on window)
		await overlay.getByRole('button', { name: 'Delete' }).click();
		const q = h.page.getByRole('dialog', { name: 'Delete it?' });
		await expect(q).toBeVisible();
		await expect(q.getByRole('button', { name: 'Confirm' })).toBeFocused();
		await h.page.keyboard.press('Escape');
		await expect(q).toHaveCount(0);
		await expect(overlay).toBeVisible();
		await expect(overlay.getByRole('button', { name: 'Delete' })).toBeFocused();

		// MenuButton menu
		await overlay.getByRole('button', { name: 'Actions' }).click();
		const menu = h.page.getByRole('menu');
		await expect(menu).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(menu).toHaveCount(0);
		await expect(overlay).toBeVisible();

		// Select list
		await overlay.getByRole('combobox').click();
		const list = h.page.getByRole('listbox');
		await expect(list).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(list).toHaveCount(0);
		await expect(overlay).toBeVisible();

		// Tooltip
		await overlay.getByRole('button', { name: 'Hint' }).hover();
		const tip = h.page.getByRole('tooltip');
		await expect(tip).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(tip).toHaveCount(0);
		await expect(overlay).toBeVisible();

		// nothing left above it: the peek closes
		await h.page.keyboard.press('Escape');
		await expect(overlay).toHaveCount(0);
	});

	test('Escape: focus entering the rail opens the peek without leaving the rail item\'s tooltip behind, so the first Escape closes the peek', async ({ h }) => {
		await h.mount('PeekFollowups', { host: 'sidebar' }, { props: { peekDelays: { open: 5000, close: 40 } } });
		await h.page.keyboard.press('Tab');
		const overlay = h.stage.locator('nav.sb.peek');
		await expect(overlay).toBeVisible();
		await expect(overlay.locator('[data-peek-id="i0"]')).toBeFocused();
		await h.settle(100);
		await expect(h.page.getByRole('tooltip')).toHaveCount(0);
		await h.page.keyboard.press('Escape');
		await expect(overlay).toHaveCount(0);
		await expect(h.stage.locator('nav.sb [data-peek-id="i0"]')).toBeFocused();
	});

	test('Escape outside the peek is unchanged: it closes the open peek, and a popover outside it as before', async ({ h }) => {
		await h.mount('PeekFollowups', { host: 'shell', content: 'layers' }, { props: { peekDelays: { open: 40, close: 5000 } } });
		const overlay = h.stage.locator('div.peek');
		await hoverRail(h, 'div.sb');
		await expect(overlay).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(overlay).toHaveCount(0);
		// a ConfirmPopover in main, no peek
		await h.page.mouse.move(900, 300);
		await h.stage.getByRole('button', { name: 'Outside' }).click();
		const q = h.page.getByRole('dialog', { name: 'Outside question?' });
		await expect(q).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(q).toHaveCount(0);
		await expect(h.stage.getByRole('button', { name: 'Outside' })).toBeFocused();
		await expect(overlay).toHaveCount(0);
	});

	test('drag: a dragstart in the overlay closes it at once; the stale pointerenter after the drop does not reopen it; a real hover does', async ({ h }) => {
		await h.mount('PeekFollowups', { host: 'shell', content: 'layers' }, { props: { peekDelays: { open: 40, close: 300 } } });
		const overlay = h.stage.locator('div.peek');
		await hoverRail(h, 'div.sb');
		await expect(overlay).toBeVisible();
		await overlay.getByTestId('drag-me').dispatchEvent('dragstart');
		await expect(overlay).toHaveCount(0, { timeout: 150 });
		// the drop, then Chrome's synthetic pointer events at the stale position over the rail
		await h.page.evaluate(() => {
			const rail = document.querySelector('#stage div.sb')!;
			const r = rail.getBoundingClientRect();
			const at = { bubbles: true, composed: true, pointerType: 'mouse', isPrimary: true, pointerId: 1, clientX: r.x + r.width / 2, clientY: r.y + 100 };
			document.dispatchEvent(new DragEvent('dragend', { bubbles: true }));
			rail.dispatchEvent(new PointerEvent('pointerover', at));
			rail.dispatchEvent(new PointerEvent('pointerenter', { ...at, bubbles: false }));
			rail.dispatchEvent(new PointerEvent('pointermove', at));
		});
		await h.settle(500);
		await expect(overlay).toHaveCount(0);
		// a real move off the rail, then back over it
		await h.page.mouse.move(900, 300);
		await hoverRail(h, 'div.sb');
		await expect(overlay).toBeVisible();
	});

	test('drag: a real HTML5 drag of an overlay link onto the page closes the peek, which stays closed', async ({ h }) => {
		await h.mount('PeekFollowups', { host: 'shell', content: 'layers' }, { props: { peekDelays: { open: 40, close: 300 } } });
		const overlay = h.stage.locator('div.peek');
		await hoverRail(h, 'div.sb');
		await expect(overlay).toBeVisible();
		await overlay.getByTestId('drag-me').dragTo(h.stage.getByTestId('content'));
		await expect(overlay).toHaveCount(0);
		await h.settle(500);
		await expect(overlay).toHaveCount(0);
	});
});

// Tooltip now skips opening on a control that went inert (the rail under the peek): its other ways in still open it
test.describe('Tooltip still opens through its guards', () => {
	const tips = (h: Harness) => h.page.locator('[role="tooltip"]', { hasText: /^Create/ });
	const trigger = (h: Harness) => h.page.getByTestId('trigger');

	test('a touch long-press', async ({ h }) => {
		await h.mount('TipDialog', { kind: 'tooltip' });
		await trigger(h).dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true, pointerId: 7, clientX: 10, clientY: 10 });
		await expect(tips(h)).toHaveCount(1, { timeout: 2000 });
		await trigger(h).dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 7 });
		await expect(tips(h)).toHaveCount(0, { timeout: 4000 });
	});

	test('a real pointer move after a modal closed under the pointer', async ({ h }) => {
		await h.mount('TipDialog', { kind: 'tooltip' });
		await trigger(h).hover();
		await expect(tips(h)).toHaveCount(1);
		await trigger(h).click();
		await expect(h.page.locator('dialog[open]')).toHaveCount(1);
		await h.page.keyboard.press('Escape');
		await expect(h.page.locator('dialog[open]')).toHaveCount(0);
		await h.settle(300);
		// the browser's own pointerenter as the modal goes away (sent here so its timing does not matter), then a real move
		await trigger(h).evaluate((t) => t.parentElement!.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' })));
		const b = (await trigger(h).boundingBox())!;
		await h.page.mouse.move(b.x + b.width / 2 + 3, b.y + b.height / 2, { steps: 3 });
		await expect(tips(h)).toHaveCount(1);
	});
});
