import { test, expect, type Harness } from './fixtures';

/*
 * axe-core is not a dependency of this repo, so the two rules these issues name are checked here the way axe evaluates them:
 *  - scrollable-region-focusable: every element that scrolls (overflow auto/scroll and content larger than its box) is focusable itself or holds something that is;
 *  - aria-tooltip-name: every role="tooltip" element has an accessible name (its text, or aria-label / aria-labelledby).
 */
const rules = (h: Harness) =>
	h.page.evaluate(() => {
		const tabbable = (e: Element) => {
			const t = e.getAttribute('tabindex');
			return (t !== null && Number(t) >= 0) || (t === null && e.matches('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),summary'));
		};
		const scrollable: string[] = [];
		for (const e of document.querySelectorAll<HTMLElement>('body *')) {
			if (e.closest('[inert],[hidden]') || e.getClientRects().length === 0) continue;
			const cs = getComputedStyle(e);
			const y = /auto|scroll/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 1;
			const x = /auto|scroll/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 1;
			if (!(x || y)) continue;
			if (tabbable(e) || [...e.querySelectorAll('*')].some((c) => tabbable(c) && c.getClientRects().length > 0)) continue;
			scrollable.push(`${e.tagName.toLowerCase()}.${e.className}`);
		}
		const tooltips: string[] = [];
		for (const t of document.querySelectorAll('[role="tooltip"]')) {
			const name = t.getAttribute('aria-label') || t.getAttribute('aria-labelledby') || (t as HTMLElement).innerText.trim() || t.textContent?.trim();
			if (!name) tooltips.push(t.id);
		}
		return { scrollable, tooltips };
	});

const body = (h: Harness) => h.stage.locator('.body').first();

test.describe('Page body is keyboard-scrollable (#269)', () => {
	test('an overflowing read-only page: tab stop, region named by the title, ring, passes the rule', async ({ h }) => {
		await h.mount('PageShell', {});
		const b = body(h);
		await expect(b).toHaveAttribute('tabindex', '0');
		await expect(b).toHaveAttribute('role', 'region');
		await expect(b).toHaveAccessibleName('Datasets');
		const labelledby = await b.getAttribute('aria-labelledby');
		await expect(h.page.locator(`h1#${labelledby}`)).toHaveText('Datasets');
		expect((await rules(h)).scrollable).toEqual([]);
		expect(await h.audit()).toEqual([]);
	});

	test('Tab reaches the body, a focus ring shows, and the arrow keys and Page Down scroll it', async ({ h }) => {
		await h.mount('PageShell', {});
		const b = body(h);
		let n = 0;
		while (!(await b.evaluate((e) => e === document.activeElement)) && n++ < 6) await h.page.keyboard.press('Tab');
		await expect(b).toBeFocused();
		expect(await b.evaluate((e) => getComputedStyle(e).outlineStyle)).not.toBe('none');
		const top = () => b.evaluate((e) => e.scrollTop);
		expect(await top()).toBe(0);
		await h.page.keyboard.press('ArrowDown');
		await expect.poll(top).toBeGreaterThan(0);
		const afterArrow = await top();
		await h.page.keyboard.press('PageDown');
		await expect.poll(top).toBeGreaterThan(afterArrow);
	});

	test('a page that fits has no tab stop and no region role', async ({ h }) => {
		await h.mount('PageShell', { tall: false });
		const b = body(h);
		await expect(b).not.toHaveAttribute('tabindex');
		await expect(b).not.toHaveAttribute('role');
		await expect(b).not.toHaveAttribute('aria-labelledby');
		expect((await rules(h)).scrollable).toEqual([]);
	});

	test('a fill page does not scroll, so it has none either', async ({ h }) => {
		await h.mount('PageShell', { fill: true });
		await expect(body(h)).not.toHaveAttribute('tabindex');
	});

	test('with a link in the body the link is the tab stop and the body is not', async ({ h }) => {
		await h.mount('PageShell', { link: true });
		const b = body(h);
		await expect(b).not.toHaveAttribute('tabindex');
		expect((await rules(h)).scrollable).toEqual([]);
		await h.page.getByTestId('lnk').focus();
		await expect(h.page.getByTestId('lnk')).toBeFocused();
	});

	test('resizing toggles the tab stop, and removing the focusable content brings it back', async ({ h }) => {
		await h.mount('PageShell', {});
		const b = body(h);
		await expect(b).toHaveAttribute('tabindex', '0');
		await h.page.setViewportSize({ width: 1100, height: 2400 });
		await expect(b).not.toHaveAttribute('tabindex');
		await expect(b).not.toHaveAttribute('role');
		await h.page.setViewportSize({ width: 1100, height: 700 });
		await expect(b).toHaveAttribute('tabindex', '0');
		await expect(b).toHaveAttribute('role', 'region');
		// content changes (not only box resizes) are noticed: a focusable control appearing takes the stop away
		await b.evaluate((e) => { const a = document.createElement('a'); a.href = '#y'; a.textContent = 'late'; a.dataset.testid = 'late'; e.prepend(a); });
		await expect(b).not.toHaveAttribute('tabindex');
		await b.evaluate((e) => e.querySelector('[data-testid=late]')!.remove());
		await expect(b).toHaveAttribute('tabindex', '0');
		// a burst of changes in one task is measured once, with the end state
		await b.evaluate((e) => { for (let i = 0; i < 3; i++) { const a = document.createElement('a'); a.href = '#z'; a.className = 'burst'; e.prepend(a); } });
		await expect(b).not.toHaveAttribute('tabindex');
		await b.evaluate((e) => { for (const a of e.querySelectorAll('.burst')) a.remove(); });
		await expect(b).toHaveAttribute('tabindex', '0');
	});

	test('an app-provided role is kept (the name still comes from the title)', async ({ h }) => {
		await h.mount('PageShell', {});
		await h.mount('Page', {}, { props: { bodyAttrs: { role: 'group', 'data-testid': 'bdy' } } });
		const b = h.page.getByTestId('bdy');
		await b.evaluate((e) => { e.style.flex = 'none'; e.style.height = '0'; });
		await expect(b).toHaveAttribute('tabindex', '0');
		await expect(b).toHaveAttribute('role', 'group');
		await expect(b).toHaveAccessibleName('Datasets');
	});

	test('an app-provided aria-label wins over the title', async ({ h }) => {
		await h.mount('PageShell', {});
		await h.mount('Page', {}, { props: { bodyAttrs: { 'aria-label': 'Records', 'data-testid': 'bdy' } } });
		const b = h.page.getByTestId('bdy');
		// the harness Page body is short: shrink it so it overflows
		await b.evaluate((e) => { e.style.flex = 'none'; e.style.height = '0'; });
		await expect(b).toHaveAttribute('tabindex', '0');
		await expect(b).toHaveAttribute('role', 'region');
		await expect(b).toHaveAccessibleName('Records');
		await expect(b).not.toHaveAttribute('aria-labelledby');
	});

	test('Dialog and Drawer bodies that overflow are reachable too', async ({ h }) => {
		await h.page.setViewportSize({ width: 1100, height: 150 });
		await h.mount('Dialog', {});
		await expect(h.page.locator('dialog[open] .body')).toHaveAttribute('tabindex', '0');
		await expect(h.page.locator('dialog[open] .body')).toHaveAccessibleName('Edit');
		expect((await rules(h)).scrollable).toEqual([]);
		await h.mount('Drawer', {});
		await h.page.setViewportSize({ width: 1100, height: 60 });
		await expect(h.page.locator('dialog[open] .body')).toHaveAttribute('tabindex', '0');
		await expect(h.page.locator('dialog[open] .body')).toHaveAccessibleName('Settings');
		expect((await rules(h)).scrollable).toEqual([]);
	});

	test('SplitPane panes and a DataTable scroll area pass the rule', async ({ h }) => {
		await h.mount('SplitPane', {}, { width: 300 });
		await h.stage.evaluate((e) => { (e.querySelector('.split') as HTMLElement).style.height = '20px'; });
		await expect(h.stage.locator('.pane.first')).toHaveAttribute('tabindex', '0');
		expect((await rules(h)).scrollable).toEqual([]);
		await h.mount('DataTable', { rows: 30 });
		expect((await rules(h)).scrollable).toEqual([]);
		// with every control inside it out of reach the scroll area itself is the tab stop, named by the caption
		const wrap = h.stage.locator('.tr-table-wrap');
		await expect(wrap).not.toHaveAttribute('tabindex');
		await wrap.evaluate((e) => { for (const x of e.children) x.setAttribute('inert', ''); });
		await expect(wrap).toHaveAttribute('tabindex', '0');
		await expect(wrap).toHaveAttribute('role', 'region');
		await expect(wrap).toHaveAccessibleName('Table');
	});

	test('Shell main takes the stop only when it scrolls, keeps its programmatic -1 otherwise, and stays a main landmark', async ({ h }) => {
		await h.mount('Shell', {});
		const m = h.page.locator('main#tr-main');
		await expect(m).toHaveAttribute('tabindex', '-1');
		// the harness fills main with buttons (each one a tab stop of its own), so hide them first
		await m.evaluate((e) => { for (const b of e.querySelectorAll('button')) b.hidden = true; const d = document.createElement('div'); d.style.height = '5000px'; d.id = 'tall'; e.append(d); });
		await expect(m).toHaveAttribute('tabindex', '0');
		await expect(m).not.toHaveAttribute('role');
		await m.evaluate((e) => e.querySelector('#tall')!.remove());
		await expect(m).toHaveAttribute('tabindex', '-1');
	});
});

test.describe('a tooltip does not outlive the modal its trigger opens (#270)', () => {
	// the Dialog's own icon-only close button shows its name-only tip when the dialog gives it focus: that one is inside the dialog and legitimate
	const tips = (h: Harness) => h.page.locator('[role="tooltip"]', { hasText: /^Create/ });
	const trigger = (h: Harness) => h.page.getByTestId('trigger');
	const dlg = (h: Harness) => h.page.locator('dialog[open]');

	for (const kind of ['button', 'tooltip', 'icon'] as const) {
		test(`${kind}: mouse click while the hover tip is showing`, async ({ h }) => {
			await h.mount('TipDialog', { kind });
			await trigger(h).hover();
			await expect(tips(h)).toHaveCount(1);
			await trigger(h).click();
			await expect(dlg(h)).toHaveCount(1);
			await expect(tips(h)).toHaveCount(0);
			const r = await rules(h);
			expect(r.tooltips).toEqual([]);
			expect(await h.audit()).toEqual([]);
			// closing the dialog: focus goes back to the trigger, the pointer is still over it, and the tip stays closed
			await h.page.keyboard.press('Escape');
			await expect(dlg(h)).toHaveCount(0);
			await expect(trigger(h)).toBeFocused();
			await h.settle(500);
			await expect(tips(h)).toHaveCount(0);
		});

		test(`${kind}: keyboard open and close`, async ({ h }) => {
			await h.mount('TipDialog', { kind });
			await trigger(h).focus();
			await h.page.keyboard.press('Shift');
			await h.page.keyboard.press('Tab');
			await h.page.keyboard.press('Shift+Tab');
			await expect(trigger(h)).toBeFocused();
			await expect(tips(h)).toHaveCount(1);
			await h.page.keyboard.press('Enter');
			await expect(dlg(h)).toHaveCount(1);
			await expect(tips(h)).toHaveCount(0);
			expect((await rules(h)).tooltips).toEqual([]);
			await h.page.keyboard.press('Escape');
			await expect(dlg(h)).toHaveCount(0);
			await expect(trigger(h)).toBeFocused();
			await h.settle(500);
			await expect(tips(h)).toHaveCount(0);
			// ...but the next real focus shows it again: Tab away and back
			await h.page.keyboard.press('Tab');
			await h.page.keyboard.press('Shift+Tab');
			await expect(trigger(h)).toBeFocused();
			await expect(tips(h)).toHaveCount(1);
		});
	}

	test('a hover that is still waiting out its delay when the dialog opens does not show afterwards', async ({ h }) => {
		await h.mount('TipDialog', { kind: 'button' });
		await trigger(h).hover();
		await h.page.evaluate(() => (document.querySelector('[data-testid=trigger]') as HTMLElement).click());
		await expect(dlg(h)).toHaveCount(1);
		await h.settle(600);
		await expect(tips(h)).toHaveCount(0);
	});

	test('a mouse press hides the tip and its focus does not bring it back; hovering again does', async ({ h }) => {
		await h.mount('TipDialog', { kind: 'button' });
		await trigger(h).hover();
		await expect(tips(h)).toHaveCount(1);
		await h.page.mouse.down();
		await expect(tips(h)).toHaveCount(0);
		await h.page.mouse.up();
		await h.page.keyboard.press('Escape'); // closes the dialog the click opened
		await expect(dlg(h)).toHaveCount(0);
		await h.settle(500);
		await expect(tips(h)).toHaveCount(0);
		await h.page.mouse.move(0, 0);
		await trigger(h).hover();
		await expect(tips(h)).toHaveCount(1);
	});
});

test.describe('long-press and label changes still behave with the modal guards (#270)', () => {
	const tips = (h: Harness) => h.page.locator('[role="tooltip"]');
	const press = (h: Harness, x: number, id = 7) => h.page.getByTestId('trigger').dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true, pointerId: id, clientX: x, clientY: 10 });

	test('a held touch shows the tip, its click is swallowed, and a drifting touch cancels', async ({ h }) => {
		await h.mount('TipDialog', { kind: 'button' });
		const t = h.page.getByTestId('trigger');
		await press(h, 10);
		await t.dispatchEvent('pointermove', { pointerType: 'touch', pointerId: 99, clientX: 500, clientY: 10 }); // another pointer: ignored
		await expect(tips(h)).toHaveCount(1, { timeout: 2000 });
		await t.dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 7 });
		await t.dispatchEvent('click');
		await expect(h.page.locator('dialog[open]')).toHaveCount(0);
		await expect(tips(h)).toHaveCount(0, { timeout: 4000 });
		await press(h, 10, 8);
		await t.dispatchEvent('pointermove', { pointerType: 'touch', pointerId: 8, clientX: 200, clientY: 10 });
		await h.settle(700);
		await expect(tips(h)).toHaveCount(0);
	});

	test('a label change under an open tip closes it, and reopens it only while the control is hovered or focused', async ({ h }) => {
		await h.mount('TipDialog', { kind: 'icon' });
		const t = h.page.getByTestId('trigger');
		await press(h, 10);
		await expect(tips(h)).toHaveCount(1, { timeout: 2000 });
		await t.evaluate((e) => e.setAttribute('aria-label', 'Make'));
		await expect(tips(h)).toHaveCount(0);
		await t.dispatchEvent('pointerup', { pointerType: 'touch', pointerId: 7 });
		await h.page.keyboard.press('Shift'); // a key press ends the touch state, so hover counts again
		await t.hover();
		await expect(tips(h)).toHaveCount(1);
		await t.evaluate((e) => e.setAttribute('aria-label', 'Build'));
		await expect(tips(h)).toHaveText('Build');
	});

	test('a shortcut-only tip (no name) shows just the keys', async ({ h }) => {
		await h.mount('Button', { icon: true, shortcut: 'mod+k' }, { props: { 'aria-label': '' } });
		await h.stage.locator('button').hover();
		await expect(tips(h)).toHaveCount(1);
		await expect(tips(h).locator('.txt')).toHaveCount(0);
	});
});
