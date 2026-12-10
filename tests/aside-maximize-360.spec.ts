import { test, expect, formatAxe, type Harness } from './fixtures';

// #360: AppShell forwards Shell's aside props (asideFlush, asideNarrow, asideWidth, asideHeight, asideLabel, storageKey), and Shell's asideMaximized.

const W = { width: 1200, height: 800 };
const N = { width: 600, height: 800 };
const base = { breakpoint: 840 };
// the initials avatar: see the AppShell entry in tests/axe-known.ts
const allow = ['label-content-name-mismatch'];

/** Whether the focused element (if any) is inside `main`. */
const focusInMain = (h: Harness) => h.page.evaluate(() => !!document.activeElement?.closest('main'));
/** The topmost element at the centre of `main`'s box is inside the aside (main cannot be clicked). */
const asideCoversMain = (h: Harness) =>
	h.stage.locator('main#tr-main').evaluate((m) => {
		const r = m.getBoundingClientRect();
		// near the top: the AppShell harness clips its 100dvh shell to 420 px
		return !!document.elementFromPoint(r.x + r.width / 2, r.y + Math.min(r.height / 2, 100))?.closest('aside');
	});

test.describe('AppShell forwards the aside props (#360)', () => {
	test('asideLabel names the aside landmark', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { parts: true, asideLabel: 'Conversation' } });
		await expect(h.stage.getByRole('complementary', { name: 'Conversation' })).toBeVisible();
		await expect(h.stage.getByRole('complementary', { name: 'Details' })).toHaveCount(0);
		await expect(h.stage.getByRole('separator')).toHaveAccessibleName('Resize conversation panel');
	});

	test('asideFlush: the body has no padding and the chat scrolls its own log', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { parts: true, asideFlush: true } });
		const body = h.stage.locator('aside .as-body');
		await expect(body).toHaveAttribute('data-flush', 'true');
		expect(await body.evaluate((el) => getComputedStyle(el).paddingTop)).toBe('0px');
		// the composer sits inside the aside, at its bottom edge (the body does not scroll as a whole)
		const [b, comp] = await Promise.all([body.boundingBox(), h.stage.getByTestId('composer').boundingBox()]);
		expect(comp!.height).toBeGreaterThan(0);
		expect(comp!.y + comp!.height).toBeLessThanOrEqual(b!.y + b!.height + 1);
		expect(comp!.y + comp!.height).toBeGreaterThanOrEqual(b!.y + b!.height - 2);
		expect(await h.stage.getByTestId('log').evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
	});

	test('asideNarrow="sheet" on a phone: a docked, non-modal sheet under main, and asideHeight binds back out', async ({ h }) => {
		await h.page.setViewportSize(N);
		await h.mount('AppShell', {}, { props: { parts: true, asideNarrow: 'sheet' } });
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-sheet', 'true');
		await expect(h.stage.locator('.as-sheet')).toBeVisible();
		await expect(h.page.locator('[role="dialog"][aria-modal="true"]')).toHaveCount(0);
		await expect(h.stage.locator('main#tr-main')).toBeVisible();
		// the sheet stays open (drawer mode would have closed it on narrowing)
		await expect(h.stage.getByTestId('bound')).toContainText('|true');
		await expect(h.stage.getByTestId('aside-bound')).toHaveText('false|320|');
		const grip = h.stage.getByRole('separator');
		await expect(grip).toHaveAttribute('aria-orientation', 'horizontal');
		const h0 = Number(await grip.getAttribute('aria-valuenow'));
		await grip.focus();
		await h.page.keyboard.press('ArrowUp');
		await expect(h.stage.getByTestId('aside-bound')).toHaveText(`false|320|${h0 + 16}`);
	});

	test('asideWidth binds back out of AppShell', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { parts: true } });
		await expect(h.stage.getByTestId('aside-bound')).toHaveText('false|320|');
		const grip = h.stage.getByRole('separator');
		await grip.focus();
		await h.page.keyboard.press('ArrowLeft');
		await expect(h.stage.getByTestId('aside-bound')).toHaveText('false|336|');
		await expect(grip).toHaveAttribute('aria-valuenow', '336');
		expect(Math.round((await h.stage.locator('aside').boundingBox())!.width)).toBe(336);
	});
});

test.describe('asideMaximized through AppShell (#360)', () => {
	test('maximize from a button in the aside: the aside covers main, focus stays on the button; restoring brings main back at its scroll position', async ({ h }) => {
		await h.page.setViewportSize(W);
		await h.mount('AppShell', {}, { props: { parts: true, tall: true } });
		const shell = h.stage.locator('.shell');
		const main = h.stage.locator('main#tr-main');
		await main.evaluate((m) => (m.scrollTop = 600));
		const btn = h.stage.getByTestId('maximize');
		await btn.click();
		await expect(shell).toHaveAttribute('data-aside-maximized', 'true');
		await expect(h.stage.getByTestId('aside-bound')).toHaveText('true|320|');
		expect(await asideCoversMain(h)).toBe(true);
		await expect(h.page.getByRole('main')).toHaveCount(0);
		await expect(h.stage.getByRole('separator')).toHaveCount(0);
		await expect(btn).toBeFocused();
		await expect(btn).toHaveAccessibleName('Maximize');
		await expect(btn).toHaveAttribute('aria-pressed', 'true');

		await btn.click();
		await expect(shell).toHaveAttribute('data-aside-maximized', 'false');
		expect(await asideCoversMain(h)).toBe(false);
		await expect(h.stage.getByTestId('main-last')).toBeAttached();
		expect(await main.evaluate((m) => m.scrollTop)).toBe(600);
		await expect(btn).toBeFocused();
		await expect(h.stage.getByRole('separator')).toHaveCount(1);
	});

	test('focus lost with the aside goes to main; closing keeps the flag; reopening from main moves focus into the aside', async ({ h }) => {
		await h.page.setViewportSize(W);
		await h.mount('AppShell', {}, { props: { parts: true, asideMaximized: true } });
		const shell = h.stage.locator('.shell');
		await expect(shell).toHaveAttribute('data-aside-maximized', 'true');
		// mounting maximized does not move focus
		expect(await h.page.evaluate(() => !!document.activeElement?.closest('aside'))).toBe(false);

		await h.stage.getByTestId('close-aside').click();
		await expect(h.stage.locator('aside')).toHaveCount(0);
		await expect(shell).toHaveAttribute('data-aside-maximized', 'false');
		await expect(h.stage.getByTestId('aside-bound')).toHaveText('true|320|');
		await expect(h.stage.locator('main#tr-main')).toBeFocused();

		// reopened from a button in main (which the aside then covers): focus moves into the aside
		await h.stage.getByTestId('main-toggle-aside').click();
		await expect(shell).toHaveAttribute('data-aside-maximized', 'true');
		await expect(h.stage.locator('aside')).toBeFocused();
		await expect(h.stage.getByRole('complementary', { name: 'Details' })).toBeVisible();
	});

	test('below the breakpoint it does nothing; widening applies it', async ({ h }) => {
		await h.page.setViewportSize(N);
		await h.mount('AppShell', {}, { props: { parts: true, asideNarrow: 'sheet', asideMaximized: true } });
		const shell = h.stage.locator('.shell');
		const main = h.stage.locator('main#tr-main');
		await expect(shell).toHaveAttribute('data-narrow', 'true');
		await expect(shell).toHaveAttribute('data-aside-maximized', 'false');
		await expect(main).toBeVisible();
		await expect(h.stage.getByTestId('aside-bound')).toHaveText('true|320|');
		await h.page.setViewportSize(W);
		await expect(shell).toHaveAttribute('data-aside-maximized', 'true');
		expect(await asideCoversMain(h)).toBe(true);
		await h.page.setViewportSize(N);
		await expect(shell).toHaveAttribute('data-aside-maximized', 'false');
		await expect(main).toBeVisible();
	});

	test('axe clean, maximized and restored', async ({ h }) => {
		await h.page.setViewportSize(W);
		await h.mount('AppShell', {}, { props: { parts: true, tall: true, asideLabel: 'Conversation' } });
		let v = await h.axe({ allow });
		expect(v, formatAxe(v)).toEqual([]);
		await h.stage.getByTestId('maximize').click();
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'true');
		v = await h.axe({ allow });
		expect(v, formatAxe(v)).toEqual([]);
	});
});

test.describe('Shell asideMaximized (#360)', () => {
	test.beforeEach(async ({ h }) => h.page.setViewportSize(W));

	test('a header toggle keeps focus; main keeps its exact width, layout and scroll position with reflowing text', async ({ h }) => {
		await h.mount('Shell', { ...base, prose: true });
		const shell = h.stage.locator('.shell');
		const main = h.stage.locator('main#tr-main');
		await main.evaluate((m) => (m.scrollTop = 1500));
		const measure = () => main.evaluate((m) => ({ w: m.clientWidth, top: m.scrollTop, h: m.scrollHeight, p: (m.querySelector('[data-testid="prose-40"]') as HTMLElement).offsetTop }));
		const before = await measure();
		const resizes = await main.evaluate((m) => {
			(window as any).__ro = 0;
			const ro = new ResizeObserver(() => (window as any).__ro++);
			ro.observe(m);
			return new Promise<number>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r((window as any).__ro))));
		});
		const toggle = h.stage.getByRole('button', { name: 'Maximize aside' });
		await toggle.click();
		await expect(shell).toHaveAttribute('data-aside-maximized', 'true');
		await expect(h.stage.getByTestId('api-max')).toHaveText('true');
		await expect(h.stage.getByTestId('aside-max')).toHaveText('true');
		await expect(toggle).toBeFocused();
		await expect(toggle).toHaveAttribute('aria-pressed', 'true');
		expect(await measure()).toEqual(before);
		expect(await asideCoversMain(h)).toBe(true);
		await toggle.click();
		await expect(shell).toHaveAttribute('data-aside-maximized', 'false');
		await expect(toggle).toBeFocused();
		expect(await measure()).toEqual(before);
		// main's box never changed, so its observers never fired
		expect(await main.evaluate(() => (window as any).__ro)).toBe(resizes);
	});

	test('Tab never reaches main while maximized, and main is out of the accessibility tree', async ({ h }) => {
		await h.mount('Shell', { ...base, links: 4, asideMaximized: true });
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'true');
		await expect(h.page.getByRole('main')).toHaveCount(0);
		await expect(h.page.getByRole('link', { name: /Ext \d/ })).toHaveCount(0);
		await h.stage.getByRole('button', { name: 'Toggle theme' }).focus();
		const seen: string[] = [];
		for (let i = 0; i < 25; i++) {
			await h.page.keyboard.press('Tab');
			expect(await focusInMain(h)).toBe(false);
			seen.push(await h.page.evaluate(() => document.activeElement?.closest('aside') ? 'aside' : document.activeElement?.tagName ?? ''));
		}
		await h.page.keyboard.press('Shift+Tab');
		expect(await focusInMain(h)).toBe(false);
		// restored, the same keys do reach main's links
		await h.stage.getByRole('button', { name: 'Maximize aside' }).click();
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'false');
		let reached = false;
		for (let i = 0; i < 25 && !reached; i++) {
			await h.page.keyboard.press('Tab');
			reached = await focusInMain(h);
		}
		expect(reached).toBe(true);
	});

	test('"Skip to content" lands in the aside while maximized, in main otherwise', async ({ h }) => {
		await h.mount('Shell', { ...base, asideMaximized: true });
		const skip = h.stage.getByRole('link', { name: 'Skip to content' });
		await skip.focus();
		await h.page.keyboard.press('Enter');
		await expect(h.stage.locator('aside')).toBeFocused();
		await h.stage.getByRole('button', { name: 'Maximize aside' }).click();
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'false');
		await skip.focus();
		await h.page.keyboard.press('Enter');
		await expect(h.stage.locator('main#tr-main')).toBeFocused();
	});

	test('a modal Dialog declared in main is usable while maximized', async ({ h }) => {
		await h.mount('Shell', { ...base, dialog: true, asideMaximized: true });
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'true');
		await h.stage.getByTestId('open-dlg').click();
		const dlg = h.page.getByRole('dialog', { name: 'Confirm from page' });
		await expect(dlg).toBeVisible();
		// the keyboard works in it (focus starts on its close button, Tab reaches OK; past the last control a native modal dialog hands Tab to the browser, never to the page under it),
		// and its button takes a real click
		expect(await dlg.evaluate((d) => d.contains(document.activeElement))).toBe(true);
		await h.page.keyboard.press('Tab');
		await expect(h.page.getByTestId('dlg-ok')).toBeFocused();
		for (let i = 0; i < 3; i++) {
			await h.page.keyboard.press('Tab');
			// the dialog is declared inside main: focus is in it, or handed to the browser (body), never on main's own content
			expect(await h.page.evaluate(() => { const a = document.activeElement; return !a || a === document.body || !!a.closest('dialog'); })).toBe(true);
		}
		const ok = h.page.getByTestId('dlg-ok');
		const box = (await ok.boundingBox())!;
		expect(await h.page.evaluate(([x, y]) => (document.elementFromPoint(x, y) as HTMLElement | null)?.dataset.testid, [box.x + box.width / 2, box.y + box.height / 2])).toBe('dlg-ok');
		await ok.click();
		await expect(dlg).toBeHidden();
		await expect(h.stage.getByTestId('dlg-count')).toHaveText('1');
	});

	test('a popover open in main is closed on maximizing', async ({ h }) => {
		await h.mount('Shell', { ...base });
		await h.stage.locator('main#tr-main').evaluate((m) => {
			const p = document.createElement('div');
			p.setAttribute('popover', 'manual');
			p.dataset.testid = 'pop';
			p.textContent = 'Menu';
			m.append(p);
			p.showPopover();
		});
		await expect(h.stage.getByTestId('pop')).toBeVisible();
		await h.stage.getByRole('button', { name: 'Maximize aside' }).click();
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'true');
		expect(await h.stage.getByTestId('pop').evaluate((p) => p.matches(':popover-open'))).toBe(false);
	});

	test('a truss popover opened in main after maximizing stays hidden instead of floating over the aside', async ({ h }) => {
		await h.mount('Shell', { ...base, asideMaximized: true });
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'true');
		const vis = await h.stage.locator('main#tr-main').evaluate((m) => {
			const p = document.createElement('div');
			p.setAttribute('popover', 'manual');
			p.setAttribute('data-tr-popover', '');
			p.textContent = 'Late menu';
			m.append(p);
			p.showPopover();
			return getComputedStyle(p).visibility;
		});
		expect(vis).toBe('hidden');
		// restored, the same surface shows again
		await h.stage.getByRole('button', { name: 'Maximize aside' }).click();
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'false');
		expect(await h.stage.locator('main#tr-main [data-tr-popover]').evaluate((p) => getComputedStyle(p).visibility)).toBe('visible');
	});

	test('restoring while the aside itself has focus leaves focus on the aside', async ({ h }) => {
		await h.mount('Shell', { ...base, asideMaximized: true });
		const aside = h.stage.locator('aside');
		await aside.focus();
		await expect(aside).toBeFocused();
		// a script-driven flip (a URL change, say): the button's own click would take focus
		await h.stage.getByRole('button', { name: 'Maximize aside' }).evaluate((b) => (b as HTMLButtonElement).click());
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'false');
		await expect(aside).toBeFocused();
	});

	test('a fractional breakpoint just under the viewport width: the flag and the layout agree', async ({ h }) => {
		// 1199.5 px: narrow's (max-width: 1199.5px) does not match a 1200 px viewport, so the takeover must apply (a rounded min-width: 1201px gate would not)
		await h.mount('Shell', { breakpoint: 1199.5, asideMaximized: true });
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-narrow', 'false');
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'true');
		expect(await asideCoversMain(h)).toBe(true);
		expect(await h.stage.locator('main#tr-main').evaluate((m) => getComputedStyle(m).visibility)).toBe('hidden');
	});

	test('focus in main moves into the aside when it takes over', async ({ h }) => {
		await h.mount('Shell', { ...base, asideMaximized: true, asideOpen: false });
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'false');
		const open = h.stage.getByTestId('open-aside');
		await open.focus();
		await h.page.keyboard.press('Enter');
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'true');
		await expect(h.stage.locator('aside')).toBeFocused();
	});

	test('an engine without :popover-open (it throws a SyntaxError) still maximizes and moves focus into the aside', async ({ h }) => {
		await h.mount('Shell', { ...base, asideMaximized: true, asideOpen: false });
		await h.stage.locator('main#tr-main').evaluate(() => {
			// as older Safari/Firefox and jsdom do: the selector itself is invalid
			const qsa = Element.prototype.querySelectorAll;
			Element.prototype.querySelectorAll = function (this: Element, sel: string) {
				if (sel.includes(':popover-open')) throw new DOMException(`'${sel}' is not a valid selector`, 'SyntaxError');
				return qsa.call(this, sel);
			} as typeof qsa;
		});
		const open = h.stage.getByTestId('open-aside');
		await open.focus();
		await h.page.keyboard.press('Enter');
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'true');
		await expect(h.stage.locator('aside')).toBeFocused();
		expect(await asideCoversMain(h)).toBe(true);
	});

	test('collapsed sidebar and footer stay; the aside spans from the rail to the shell edge', async ({ h }) => {
		await h.mount('Shell', { ...base, sidebarCollapsed: true, asideMaximized: true });
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'true');
		const [sb, as, ft, sh, hd] = await Promise.all(['.shell > .sb', 'aside', '.ft', '.shell', '.hd'].map((s) => h.stage.locator(s).boundingBox()));
		expect(sb!.width).toBeLessThan(100);
		expect(Math.abs(as!.x - (sb!.x + sb!.width))).toBeLessThanOrEqual(1);
		expect(Math.abs(as!.x + as!.width - (sh!.x + sh!.width))).toBeLessThanOrEqual(1);
		expect(as!.y).toBeGreaterThanOrEqual(hd!.y + hd!.height - 1);
		expect(as!.y + as!.height).toBeLessThanOrEqual(ft!.y + 1);
		await expect(h.stage.getByTestId('footer-content')).toBeVisible();
		await expect(h.stage.getByTestId('sb-api')).toHaveAttribute('data-collapsed', 'true');
	});

	test('RTL: maximized spans from the sidebar to the left edge; restored, the grip is back on the inline-start edge', async ({ h }) => {
		await h.mount('Shell', { ...base, rtl: true, asideMaximized: true });
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'true');
		const [sb, as, sh] = await Promise.all(['.shell > .sb', 'aside', '.shell'].map((s) => h.stage.locator(s).boundingBox()));
		expect(Math.abs(as!.x + as!.width - sb!.x)).toBeLessThanOrEqual(1);
		expect(Math.abs(as!.x - sh!.x)).toBeLessThanOrEqual(1);
		await h.stage.getByRole('button', { name: 'Maximize aside' }).click();
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-aside-maximized', 'false');
		const grip = h.stage.getByRole('separator');
		const [g, a2] = await Promise.all([grip.boundingBox(), h.stage.locator('aside').boundingBox()]);
		expect(Math.abs(g!.x + g!.width / 2 - (a2!.x + a2!.width))).toBeLessThanOrEqual(1);
	});

	test('crossing the breakpoint in panel mode keeps the same aside (draft, log scroll) and focus', async ({ h }) => {
		await h.mount('Shell', { ...base, asideNarrow: 'panel', asideFlush: true, asideMaximized: true });
		const shell = h.stage.locator('.shell');
		await expect(shell).toHaveAttribute('data-aside-maximized', 'true');
		await h.stage.locator('aside').evaluate((a) => ((a as any).__tag = 'same'));
		await h.stage.getByTestId('log').evaluate((l) => (l.scrollTop = 300));
		const composer = h.stage.getByTestId('composer');
		await composer.fill('draft');
		await h.page.setViewportSize(N);
		await expect(shell).toHaveAttribute('data-narrow', 'true');
		await expect(shell).toHaveAttribute('data-aside-maximized', 'false');
		await expect(h.stage.locator('main#tr-main')).toBeHidden();
		expect(await h.stage.locator('aside').evaluate((a) => (a as any).__tag)).toBe('same');
		await expect(composer).toHaveValue('draft');
		await expect(composer).toBeFocused();
		expect(await h.stage.getByTestId('log').evaluate((l) => l.scrollTop)).toBe(300);
		await h.page.setViewportSize(W);
		await expect(shell).toHaveAttribute('data-aside-maximized', 'true');
		expect(await h.stage.locator('aside').evaluate((a) => (a as any).__tag)).toBe('same');
		await expect(composer).toHaveValue('draft');
	});

	test('panel mode: focus in main moves into the panel when it opens', async ({ h }) => {
		await h.page.setViewportSize(N);
		await h.mount('Shell', { ...base, asideNarrow: 'panel', asideOpen: false });
		const open = h.stage.getByTestId('open-aside');
		await open.focus();
		await h.page.keyboard.press('Enter');
		await expect(h.stage.locator('main#tr-main')).toBeHidden();
		await expect(h.stage.locator('aside')).toBeFocused();
		await expect(h.stage.getByRole('button', { name: 'Maximize aside' })).toHaveCount(0);
	});

	test('crossing the breakpoint in drawer mode: narrowing closes the aside (flag kept), widening reopens it maximized', async ({ h }) => {
		await h.mount('Shell', { ...base, asideMaximized: true });
		const shell = h.stage.locator('.shell');
		await expect(shell).toHaveAttribute('data-aside-maximized', 'true');
		await h.page.setViewportSize(N);
		await expect(h.stage.getByTestId('aside-state')).toHaveText('false');
		await expect(shell).toHaveAttribute('data-aside-maximized', 'false');
		await expect(h.stage.getByTestId('api-max')).toHaveText('false');
		await expect(h.stage.getByTestId('aside-max')).toHaveText('true');
		await expect(h.stage.locator('main#tr-main')).toBeVisible();
		await h.page.setViewportSize(W);
		await expect(h.stage.getByTestId('aside-state')).toHaveText('true');
		await expect(shell).toHaveAttribute('data-aside-maximized', 'true');
	});

	test('axe clean with a page dialog open over the maximized aside', async ({ h }) => {
		await h.mount('Shell', { ...base, dialog: true, asideMaximized: true });
		let v = await h.axe({ include: 'page' });
		expect(v, formatAxe(v)).toEqual([]);
		await h.stage.getByTestId('open-dlg').click();
		await expect(h.page.getByRole('dialog')).toBeVisible();
		v = await h.axe({ include: 'page' });
		expect(v, formatAxe(v)).toEqual([]);
	});
});
