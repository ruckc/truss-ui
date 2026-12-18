import { test, expect, expectNoAxeViolations } from './fixtures';
import type { Harness } from './fixtures';

// #380: tab-style primary navigation: NavLink / NavList `variant="tab"`, icons that collapse, AppShell's `navRow`, `menu` and `center`.

const row = (h: Harness) => h.stage.getByRole('navigation', { name: 'Sections' });
const link = (h: Harness, name: string) => row(h).getByRole('link', { name, exact: true });
const mount = async (h: Harness, props: Record<string, unknown> = {}, width = 1200) => {
	await h.page.setViewportSize({ width, height: 800 });
	await h.mount('AppShell', {}, { width: Math.min(width, 1100), props: { navRow: true, ...props } });
};

test.describe('tab-style navigation (#380)', () => {
	test('links in a nav with aria-current, not a tablist; only the current one is underlined, in every state a focus ring shows', async ({ h }) => {
		await mount(h);
		await expect(row(h).getByRole('link')).toHaveCount(7);
		await expect(h.stage.getByRole('tablist')).toHaveCount(0);
		await expect(link(h, 'Home')).toHaveAttribute('aria-current', 'page');
		await expect(row(h).locator('[aria-current]')).toHaveCount(1);
		const bar = (name: string) => link(h, name).evaluate((a) => { const s = getComputedStyle(a, '::after'); return s.content === 'none' ? 0 : parseFloat(s.height); });
		expect(await bar('Home')).toBeGreaterThan(1);
		expect(await bar('Projects')).toBe(0);
		await link(h, 'Home').focus();
		await h.page.keyboard.press('Tab');
		await expect(link(h, 'Projects')).toBeFocused(); // plain links: each is a tab stop
		expect(await link(h, 'Projects').evaluate((a) => getComputedStyle(a).boxShadow)).toContain('inset');
		await expectNoAxeViolations(h);
	});

	test('the row sits under the bar and stays there while main scrolls', async ({ h }) => {
		await mount(h, { tall: true });
		const at = async () => ({ bar: (await h.stage.locator('header').boundingBox())!, row: (await h.stage.locator('.nav-row').boundingBox())! });
		const before = await at();
		// a theme whose chrome floats (--tr-chrome-inset) floats the row by the same inset
		const inset = await h.stage.locator('header').evaluate((e) => parseFloat(getComputedStyle(e).marginTop));
		expect(before.row.y - (before.bar.y + before.bar.height)).toBeCloseTo(inset, 1);
		expect(await h.stage.locator('header').evaluate((e) => getComputedStyle(e).borderBottomColor)).toBe('rgba(0, 0, 0, 0)'); // one rule, under the row
		expect(before.row.width).toBe(before.bar.width);
		await h.stage.locator('#tr-main').evaluate((m) => { m.scrollTop = 900; });
		expect((await at()).row).toEqual(before.row);
	});

	test('a dropdown of the app that hangs from the bar covers the row', async ({ h }) => {
		await mount(h, { center: 'dropdown' });
		const b = (await h.stage.getByTestId('app-dropdown').boundingBox())!, r = (await h.stage.locator('.nav-row').boundingBox())!;
		expect(b.y + b.height).toBeGreaterThan(r.y + r.height);
		expect(await h.page.evaluate(([x, y]) => document.elementFromPoint(x, y)!.getAttribute('data-testid'), [b.x + 20, r.y + r.height / 2])).toBe('app-dropdown');
	});

	test('below collapseLabelBelow only icons show; the labels stay the names and become tooltips', async ({ h }) => {
		await mount(h, {}, 600);
		const label = link(h, 'Projects').locator('.lbl');
		expect((await label.boundingBox())!.width).toBeGreaterThan(20);
		await link(h, 'Projects').focus();
		await h.settle(50);
		await expect(h.page.getByRole('tooltip', { includeHidden: true })).toHaveCount(0); // the label is visible: no tooltip
		await h.page.setViewportSize({ width: 400, height: 800 });
		expect((await label.boundingBox())!.width).toBeLessThanOrEqual(1);
		await expect(link(h, 'Projects')).toHaveAccessibleName('Projects');
		await link(h, 'Home').focus();
		await h.page.keyboard.press('Tab');
		await expect(h.page.locator('.tr-tip, [role=tooltip]').first()).toContainText('Projects');
		// every link is still a full-height target
		const b = (await link(h, 'Projects').boundingBox())!;
		expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(28);
	});

	for (const dir of ['ltr', 'rtl'] as const)
		test(`a row that does not fit scrolls sideways, keeping the current link in view, and never widens the page (${dir})`, async ({ h }) => {
			await h.page.setViewportSize({ width: 430, height: 800 });
			await h.page.evaluate((d) => { document.documentElement.dir = d; }, dir);
			await h.mount('AppShell', {}, { width: 380, props: { navRow: true, section: 'settings' }, bind: ['section'] });
			const ul = row(h).locator('ul');
			const inside = (name: string) => link(h, name).evaluate((a) => { const r = a.getBoundingClientRect(), v = a.closest('ul')!.getBoundingClientRect(); return r.left >= v.left - 1 && r.right <= v.right + 1; });
			expect(await ul.evaluate((u) => u.scrollWidth > u.clientWidth)).toBe(true);
			expect(await inside('Settings')).toBe(true);
			expect(await inside('Home')).toBe(false);
			const fade = () => ul.getAttribute('data-fade');
			const [start, end] = dir === 'ltr' ? ['left', 'right'] : ['right', 'left'];
			await expect.poll(fade).toContain(start); // more links before the current one
			await expect.poll(() => ul.evaluate((u) => getComputedStyle(u).maskImage)).toContain('gradient');
			await h.set('section', 'home');
			await expect.poll(() => inside('Home')).toBe(true);
			await expect.poll(fade).toBe(end); // at the first link: only the end fades
			expect(await h.stage.evaluate((s) => s.scrollWidth <= s.clientWidth)).toBe(true);
		});

	test('collapseLabelBelow={true} follows the app-wide narrow breakpoint (640 px)', async ({ h }) => {
		const items = [{ label: 'Home', href: '#home', icon: 'home', current: true }, { label: 'Docs', href: '#docs', icon: 'file' }];
		const width = async (w: number) => {
			await h.page.setViewportSize({ width: w, height: 600 });
			await h.mount('NavList', {}, { props: { label: 'Sections', variant: 'tab', collapseLabelBelow: true, items } });
			return (await row(h).locator('.lbl').first().boundingBox())!.width;
		};
		expect(await width(700)).toBeGreaterThan(20);
		expect(await width(600)).toBeLessThanOrEqual(1);
	});

	test('a current link that is already in view does not scroll the row', async ({ h }) => {
		await h.page.setViewportSize({ width: 430, height: 800 });
		await h.mount('AppShell', {}, { width: 380, props: { navRow: true, section: 'home' }, bind: ['section'] });
		const ul = row(h).locator('ul');
		expect(await ul.evaluate((u) => u.scrollWidth > u.clientWidth)).toBe(true);
		await h.set('section', 'projects'); // the second link, fully visible
		await expect(link(h, 'Projects')).toHaveAttribute('aria-current', 'page');
		await h.settle(100);
		expect(await ul.evaluate((u) => u.scrollLeft)).toBe(0);
	});

	test('menu goes in the bar and collapses into a drawer at the shell breakpoint; center shows beside it', async ({ h }) => {
		await mount(h, { navRow: false, menu: true, center: true, actions: false });
		const header = h.stage.locator('header');
		await expect(header.getByRole('navigation', { name: 'Main' })).toBeVisible();
		await expect(header.getByTestId('center-slot')).toBeVisible();
		await expect(header.getByRole('button', { name: 'Menu', exact: true })).toBeHidden();
		await h.page.setViewportSize({ width: 800, height: 800 });
		await expect(header.getByRole('navigation', { name: 'Main' })).toBeHidden();
		await header.getByRole('button', { name: 'Menu', exact: true }).click();
		await expect(h.page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Team' })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(header.getByRole('button', { name: 'Menu', exact: true })).toBeFocused();
		// its own breakpoints
		await mount(h, { navRow: false, menu: true, menuCollapseBelow: 500, actions: false }, 800);
		await expect(header.getByRole('navigation', { name: 'Main' })).toBeVisible();
		await mount(h, { navRow: false, menu: true, menuHiddenBelow: 900, actions: false }, 800);
		await expect(header.getByRole('navigation', { name: 'Main' })).toBeHidden();
		await expect(header.getByRole('button', { name: 'Menu', exact: true })).toBeHidden();
	});

	test('without the new props the bar and links are as before', async ({ h }) => {
		await mount(h, { navRow: false });
		await expect(h.stage.locator('.nav-row')).toHaveCount(0);
		await expect(h.stage.getByRole('button', { name: 'Menu', exact: true })).toHaveCount(0);
		await h.mount('NavLink', {});
		expect(await h.stage.locator('a').evaluate((a) => [a.getAttribute('data-variant'), a.innerHTML.replace(/<!--.*?-->/g, '')])).toEqual([null, '<span>Docs</span>']);
	});
});
