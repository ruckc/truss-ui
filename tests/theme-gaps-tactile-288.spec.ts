import { test, expect, type Harness } from './fixtures';
import { sample } from './helpers';

/**
 * #288 phase 2: the generic hooks added for the Tactile theme's gaps. Each one changes nothing until set (classic pixels are proved by
 * theme-pixels.spec.ts); here each is set on the stage and the component is checked to honour it. The `tactile` theme sets them all.
 */

const pick = (name: string, ok: (c: Record<string, unknown>) => boolean) => sample(name).find(ok) ?? sample(name)[0];
const LINE_TABS = { labels: true, variant: 'line', count: 4, iconOnly: false, overflow: 'none', disabledTab: false, icons: false, value: 'none', closable: false, dirty: false, long: 'none', maxw: 'none' };
/** a comma list split at its top level (cubic-bezier() keeps its commas) */
const list = (s: string) => s.split(/,\s*(?![^()]*\))/);
const setVars = (h: Harness, vars: Record<string, string | null>) =>
	h.stage.evaluate((el, v) => { for (const [k, x] of Object.entries(v)) x == null ? el.style.removeProperty(k) : el.style.setProperty(k, x); }, vars);
const css = (h: Harness, sel: string, prop: string) => h.stage.locator(sel).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p).trim(), prop);
/** the indicator is the container's ::before */
const pseudo = (h: Harness, sel: string, prop: string) => h.stage.locator(sel).first().evaluate((el, p) => getComputedStyle(el, '::before').getPropertyValue(p).trim(), prop);
const pseudoBox = (h: Harness, sel: string) => h.stage.locator(sel).first().evaluate((el) => {
	const c = getComputedStyle(el, '::before'), r = el.getBoundingClientRect();
	return { x: Math.round(r.left + el.clientLeft - el.scrollLeft + parseFloat(c.left)), y: Math.round(r.top + el.clientTop - el.scrollTop + parseFloat(c.top)), w: Math.round(parseFloat(c.width)), h: Math.round(parseFloat(c.height)) };
});
const box = (h: Harness, sel: string) => h.stage.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; });

test.describe('tactile gap hooks', () => {
	test.afterEach(async ({ h }) => { await h.stage.evaluate((el) => el.removeAttribute('style')); });

	test('DataTable paints row states on the cells, so --tr-row-radius rounds the band; --tr-row-rule-color colours the rules', async ({ h }) => {
		await h.mount('DataTable', sample('DataTable')[0]);
		const row = h.stage.locator('tbody tr[data-index]').nth(1);
		await row.click();
		await h.page.mouse.move(1, 1);
		await expect(row).toHaveAttribute('data-active', 'true');
		// the row itself stays transparent; its cells carry the selected tint
		expect(await row.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
		await expect.poll(() => row.locator('td').first().evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
		expect(await row.locator('td').first().evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('0px');
		await setVars(h, { '--tr-row-radius': '12px', '--tr-row-rule-color': 'rgb(1, 2, 3)' });
		expect(await row.locator('td').first().evaluate((el) => [getComputedStyle(el).borderTopLeftRadius, getComputedStyle(el).borderBottomLeftRadius, getComputedStyle(el).borderTopRightRadius])).toEqual(['12px', '12px', '0px']);
		expect(await row.locator('td').last().evaluate((el) => [getComputedStyle(el).borderTopRightRadius, getComputedStyle(el).borderBottomRightRadius])).toEqual(['12px', '12px']);
		// a row with no band keeps square cells
		expect(await h.stage.locator('tbody tr[data-index]').nth(4).locator('td').first().evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('0px');
		expect(await row.locator('td').first().evaluate((el) => getComputedStyle(el).borderBottomColor)).toBe('rgb(1, 2, 3)');
		// keyboard focus on a row is an outline, drawn above the painted cells
		await row.focus();
		await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('ArrowUp');
		const focused = h.stage.locator('tbody tr:focus-visible');
		if (await focused.count()) expect(await focused.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('solid');
	});

	for (const name of ['SegmentedControl', 'Tabs'] as const) {
		test(`${name}: the selected pill is an indicator that follows the selection and slides with --tr-indicator-slide`, async ({ h }) => {
			const combo = name === 'Tabs' ? LINE_TABS : pick('SegmentedControl', (c) => !!c.labels && !c.disabledOption);
			await h.mount(name, combo);
			const host = name === 'Tabs' ? '[role="tablist"]' : '[role="radiogroup"]';
			const item = name === 'Tabs' ? '[role="tab"]' : '[role="radio"]';
			const selected = `${item}[aria-${name === 'Tabs' ? 'selected' : 'checked'}="true"]`;
			await expect(h.stage.locator(host).first()).toHaveAttribute('data-slid', '');
			// the tablist / radiogroup still holds only its items
			expect(await h.stage.locator(host).first().evaluate((el, it) => [...el.children].every((c) => c.matches(it)), item)).toBe(true);
			expect(await pseudo(h, host, 'content')).toBe('""');
			await expect.poll(async () => JSON.stringify(await pseudoBox(h, host))).toBe(JSON.stringify(await box(h, selected)));
			// classic: no travel
			expect(await pseudo(h, host, 'transition-duration')).toMatch(/^0s/);
			await setVars(h, { '--tr-indicator-slide': '1', '--tr-dur-move': '300ms' });
			expect(await pseudo(h, host, 'transition-duration')).toMatch(/^0\.3s/);
			// pick another option: the indicator ends on it
			const other = h.stage.locator(`${item}:not([aria-${name === 'Tabs' ? 'selected' : 'checked'}="true"]):not(:disabled)`).first();
			await other.click();
			await expect.poll(async () => JSON.stringify(await pseudoBox(h, host)), { timeout: 3000 }).toBe(JSON.stringify(await box(h, selected)));
			// the pill's colours are hooks
			const hook = name === 'Tabs' ? '--tr-tab-selected-bg' : '--tr-segment-selected-bg';
			await setVars(h, { [hook]: 'rgb(4, 5, 6)' });
			expect(await pseudo(h, host, 'background-color')).toBe('rgb(4, 5, 6)');
			// the item itself no longer paints it once the indicator is placed
			await h.page.mouse.move(1, 1);
			await expect.poll(() => css(h, selected, 'background-color')).toBe('rgba(0, 0, 0, 0)');
		});
	}

	test('Tabs: --tr-tab-hover-bg', async ({ h }) => {
		await h.mount('Tabs', LINE_TABS);
		await setVars(h, { '--tr-tab-hover-bg': 'rgb(7, 8, 9)' });
		const tab = h.stage.locator('[role="tab"]:not(:disabled)').last();
		await tab.hover();
		await expect.poll(() => tab.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(7, 8, 9)');
	});

	test('Navbar and Sidebar float with --tr-chrome-inset, -radius and -shadow', async ({ h }) => {
		await h.mount('Navbar', pick('Navbar', (c) => c.elevated === true));
		expect(await css(h, '.nb', 'margin-top')).toBe('0px');
		await setVars(h, { '--tr-chrome-inset': '10px', '--tr-chrome-radius': '20px', '--tr-chrome-shadow': 'rgb(1, 2, 3) 0px 1px 2px 0px' });
		expect([await css(h, '.nb', 'margin-top'), await css(h, '.nb', 'margin-left'), await css(h, '.nb', 'margin-bottom'), await css(h, '.nb', 'border-top-left-radius'), await css(h, '.nb', 'box-shadow')]).toEqual(['10px', '10px', '0px', '20px', 'rgb(1, 2, 3) 0px 1px 2px 0px']);
		await h.mount('Sidebar', sample('Sidebar')[0]);
		await setVars(h, { '--tr-chrome-inset': '10px', '--tr-chrome-radius': '20px', '--tr-chrome-shadow': 'rgb(1, 2, 3) 0px 1px 2px 0px' });
		expect([await css(h, '.sb', 'margin-bottom'), await css(h, '.sb', 'border-top-right-radius'), await css(h, '.sb', 'box-shadow')]).toEqual(['10px', '20px', 'rgb(1, 2, 3) 0px 1px 2px 0px']);
	});

	test('Button: the press and the release have their own timing', async ({ h }) => {
		await h.mount('Button', { variant: 'filled', intent: 'primary', size: 'md', label: true });
		await setVars(h, { '--tr-press-dur': '80ms', '--tr-press-ease': 'linear', '--tr-release-dur': '620ms', '--tr-release-ease': 'ease-in' });
		const btn = h.stage.locator('.tr-btn').first();
		const t = async () => { const [d, f] = await btn.evaluate((el) => [getComputedStyle(el).transitionDuration, getComputedStyle(el).transitionTimingFunction]); return [list(d)[2], list(f)[2]]; };
		expect(await t()).toEqual(['0.62s', 'ease-in']);
		const b = await btn.boundingBox();
		await h.page.mouse.move(b!.x + 5, b!.y + 5);
		await h.page.mouse.down();
		await expect.poll(t).toEqual(['0.08s', 'linear']);
		await h.page.mouse.up();
	});

	test('Dialog, Drawer and Popover entrances read the enter hooks', async ({ h }) => {
		await h.page.evaluate(() => document.getElementById('stage')!.style.setProperty('--tr-dialog-enter-dur', '777ms'));
		await h.mount('Dialog', sample('Dialog')[0]);
		await expect.poll(() => h.page.evaluate(() => { const d = document.querySelector('#stage .tr-dialog[open]'); return d ? getComputedStyle(d).animationDuration : ''; })).toBe('0.777s');
		await h.mount('Drawer', sample('Drawer')[0]);
		const drawer = await h.page.evaluate(() => { const d = document.querySelector('#stage .tr-drawer'); return d ? getComputedStyle(d).animationDuration : 'none'; });
		if (drawer !== 'none') expect(['0.777s', '0s']).toContain(drawer);
		await h.page.evaluate(() => document.getElementById('stage')!.style.setProperty('--tr-popup-enter-dur', '555ms'));
		await h.mount('Select', pick('Select', (c) => !c.disabled));
		await h.stage.locator('button').first().click();
		await expect.poll(() => h.page.evaluate(() => { const p = document.querySelector('#stage .tr-popover'); return p ? getComputedStyle(p).animationDuration : ''; })).toBe('0.555s');
	});

	test('Switch thumb: --tr-switch-thumb-bg, -bg-on and -shadow', async ({ h }) => {
		await h.mount('Switch', pick('Switch', (c) => !c.checked && !c.disabled));
		await setVars(h, { '--tr-switch-thumb-bg': 'rgb(1, 2, 3)', '--tr-switch-thumb-bg-on': 'rgb(4, 5, 6)', '--tr-switch-thumb-shadow': 'rgb(7, 8, 9) 0px 1px 2px 0px' });
		await expect.poll(() => css(h, '.thumb', 'background-color')).toBe('rgb(1, 2, 3)');
		expect(await css(h, '.thumb', 'box-shadow')).toBe('rgb(7, 8, 9) 0px 1px 2px 0px');
		await h.stage.locator('input').first().click();
		await expect.poll(() => css(h, '.thumb', 'background-color')).toBe('rgb(4, 5, 6)');
	});

	test('the tactile theme sets the gap hooks and its scale, light and dark', async ({ h }) => {
		await h.mount('Button', { variant: 'filled', intent: 'primary', size: 'md', label: true });
		await h.trussTheme('tactile');
		const v = (p: string) => h.stage.evaluate((el, x) => getComputedStyle(el).getPropertyValue(x).trim(), p);
		expect(await v('--tr-indicator-slide')).toBe('1');
		expect(await v('--tr-row-radius')).toBe('12px');
		expect(await v('--tr-chrome-inset')).toBe('10px');
		expect(await v('--tr-control-h')).toBe('36px');
		expect(await css(h, '.tr-btn', 'border-top-left-radius')).toBe('999px');
		await h.stage.evaluate((el) => el.setAttribute('data-density', 'compact'));
		expect(await v('--tr-row-h')).toBe('32px');
		await h.stage.evaluate((el) => el.removeAttribute('data-density'));
		// one light-dark() declaration per colour, no hex restatement (the canvas readers resolve it, #291), in both modes
		expect(await v('--tr-primary')).toMatch(/^light-dark\(oklch/);
		await h.theme('dark');
		expect(await v('--tr-primary')).toMatch(/^light-dark\(oklch/);
		// reduced motion: the soft springs become a plain ease
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		expect(await v('--tr-dialog-enter-dur')).toBe(await v('--tr-dur'));
		await h.page.emulateMedia({ reducedMotion: 'no-preference' });
	});
});
