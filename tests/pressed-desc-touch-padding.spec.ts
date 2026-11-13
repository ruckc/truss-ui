import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

const rec = { onpressedchange: '(rec) => (v) => rec("pc", v)', onclick: '(rec) => () => rec("click")' };
const vals = async (h: Harness, name: string) => (await h.events(name)).map((e: any) => e.args[0]);

// ───────────────────────────── #91 Button pressed
if (wanted('Button'))
	test.describe('Button pressed', () => {
		const btn = (h: Harness) => h.stage.getByRole('button');
		const variants = ['filled', 'tonal', 'outlined', 'minimal'];
		const intents = ['primary', 'secondary', 'neutral', 'success', 'warning', 'danger'];

		test('no pressed state by default, aria-pressed when pressed is set', async ({ h }) => {
			await h.mount('Button', { label: true });
			await expect(btn(h)).not.toHaveAttribute('aria-pressed');
			await h.mount('Button', { label: true }, { props: { pressed: false } });
			await expect(btn(h)).toHaveAttribute('aria-pressed', 'false');
			await h.mount('Button', { label: true, pressed: true });
			await expect(btn(h)).toHaveAttribute('aria-pressed', 'true');
		});

		for (const theme of ['light', 'dark'] as const)
			test(`pressed look is consistent across variants and intents (${theme}) and keeps readable text`, async ({ h }) => {
				await h.theme(theme);
				// a pointer left over the stage by an earlier test would measure the hover look instead
				await h.page.mouse.move(0, 0);
				for (const intent of intents) {
					const seen: string[] = [];
					for (const variant of variants) {
						await h.mount('Button', { variant, intent, label: true, pressed: true });
						const s = await btn(h).evaluate((el) => { const c = getComputedStyle(el); return { bg: c.backgroundColor, fg: c.color, shadow: c.boxShadow }; });
						seen.push(`${s.bg}|${s.fg}|${s.shadow}`);
						// contrast of the label against the pressed fill
						const ratio = await h.page.evaluate(([bg, fg]) => {
							const lum = (css: string) => {
								// rgb() channels are 0-255; color(srgb ...) (from color-mix) channels are 0-1
								const m = css.match(/[\d.]+/g)!.map(Number);
								const k = css.startsWith('color(') ? 1 : 255;
								const [r, g, b] = m.slice(0, 3).map((v) => { v /= k; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
								return 0.2126 * r + 0.7152 * g + 0.0722 * b;
							};
							const [a, b] = [lum(bg), lum(fg)].sort((x, y) => y - x);
							return (a + 0.05) / (b + 0.05);
						}, [s.bg, s.fg] as const);
						expect(ratio, `${variant}/${intent}/${theme}`).toBeGreaterThanOrEqual(4.5);
						expect(s.shadow).not.toBe('none');
					}
					expect(new Set(seen).size, `${intent}: all variants share one pressed look`).toBe(1);
				}
			});

		test('the pressed look differs from the unpressed one', async ({ h }) => {
			for (const variant of variants) {
				await h.mount('Button', { variant, label: true });
				const off = await btn(h).evaluate((el) => getComputedStyle(el).boxShadow + getComputedStyle(el).backgroundColor);
				await h.mount('Button', { variant, label: true, pressed: true });
				const on = await btn(h).evaluate((el) => getComputedStyle(el).boxShadow + getComputedStyle(el).backgroundColor);
				expect(on, variant).not.toBe(off);
			}
		});

		test('toggle flips pressed, fires onpressedchange for user clicks only and still calls onclick', async ({ h }) => {
			await h.mount('Button', { label: true }, { props: { toggle: true }, fns: rec, bind: ['pressed'] });
			await expect(btn(h)).toHaveAttribute('aria-pressed', 'false');
			await btn(h).click();
			await expect(btn(h)).toHaveAttribute('aria-pressed', 'true');
			expect(await h.val('pressed')).toBe(true);
			await btn(h).click();
			expect(await h.val('pressed')).toBe(false);
			expect(await vals(h, 'pc')).toEqual([true, false]);
			expect((await h.events('click')).length).toBe(2);
			await h.set('pressed', true); // programmatic
			await expect(btn(h)).toHaveAttribute('aria-pressed', 'true');
			expect(await vals(h, 'pc')).toEqual([true, false]);
			await h.page.keyboard.press('Tab');
			await btn(h).focus();
			await h.page.keyboard.press('Enter');
			expect(await vals(h, 'pc')).toEqual([true, false, false]);
		});

		test('without toggle a click does not flip pressed', async ({ h }) => {
			await h.mount('Button', { label: true, pressed: true }, { fns: rec });
			await btn(h).click();
			await expect(btn(h)).toHaveAttribute('aria-pressed', 'true');
			expect(await h.events('pc')).toEqual([]);
			expect((await h.events('click')).length).toBe(1);
		});

		test('preventDefault in onclick cancels the toggle', async ({ h }) => {
			await h.mount('Button', { label: true }, { props: { toggle: true }, fns: { onclick: '() => (e) => e.preventDefault()', ...{ onpressedchange: rec.onpressedchange } } });
			await btn(h).click();
			await expect(btn(h)).toHaveAttribute('aria-pressed', 'false');
			expect(await h.events('pc')).toEqual([]);
		});

		test('link buttons have no pressed state', async ({ h }) => {
			await h.mount('Button', { label: true, href: true });
			await expect(h.stage.getByRole('link')).not.toHaveAttribute('aria-pressed');
		});
	});

// ───────────────────────────── #92 Switch / Checkbox label + description
for (const [name, role, tid] of [['Switch', 'switch', 'sw'], ['Checkbox', 'checkbox', 'cb']] as const)
	if (wanted(name))
		test.describe(`${name} label and description`, () => {
			test('label, description and children render with the description wired to the input', async ({ h }) => {
				await h.mount(name, { label: true, description: true, children: true, checked: false });
				const input = h.stage.getByRole(role);
				await expect(h.stage.locator('.lbl')).toHaveText('Label text');
				const desc = h.stage.locator('small', { hasText: 'Helper text' });
				await expect(desc).toBeVisible();
				const id = await desc.getAttribute('id');
				await expect(input).toHaveAttribute('aria-describedby', id!);
				await expect(h.stage.getByText(name === 'Switch' ? 'Notifications' : 'Accept')).toBeVisible();
				await expect(input).toHaveAccessibleName(/Label text/);
				await expect(input).toHaveAccessibleDescription('Helper text');
				// the label is heavier than the muted description, which is smaller
				const [lw, ds, dc, lc] = await Promise.all([
					h.stage.locator('.lbl').evaluate((e) => Number(getComputedStyle(e).fontWeight)),
					desc.evaluate((e) => parseFloat(getComputedStyle(e).fontSize)),
					desc.evaluate((e) => getComputedStyle(e).color),
					h.stage.locator('.lbl').evaluate((e) => getComputedStyle(e).color)
				]);
				expect(lw).toBeGreaterThanOrEqual(500);
				expect(ds).toBeLessThan(parseFloat(await h.stage.locator('.lbl').evaluate((e) => getComputedStyle(e).fontSize)));
				expect(dc).not.toBe(lc);
			});

			test('a caller aria-describedby is kept alongside ours; no description adds none', async ({ h }) => {
				await h.mount(name, { label: true, description: true, checked: false }, { props: { 'aria-describedby': 'ext' } });
				const id = await h.stage.locator('small').getAttribute('id');
				await expect(h.stage.getByRole(role)).toHaveAttribute('aria-describedby', `ext ${id}`);
				await h.mount(name, { label: true, checked: false });
				await expect(h.stage.getByRole(role)).not.toHaveAttribute('aria-describedby');
				await expect(h.stage.locator('small')).toHaveCount(0);
				await h.mount(name, { description: true, checked: false }, { props: { 'aria-label': 'x' } });
				await expect(h.stage.locator('.lbl')).toHaveCount(0);
				await expect(h.stage.getByRole(role)).toHaveAccessibleDescription('Helper text');
			});

			test('clicking the label toggles, and rest forwarding still reaches the input', async ({ h }) => {
				await h.mount(name, { label: true, description: true, checked: false });
				await h.stage.locator('.lbl').click();
				expect(await h.val('checked')).toBe(true);
				await expect(h.stage.getByTestId(tid)).toHaveAttribute('type', 'checkbox');
				await h.stage.locator('small', { hasText: 'Helper text' }).click();
				expect(await h.val('checked')).toBe(false);
			});

			test('control and text are top-aligned with a description, like RadioGroup options', async ({ h }) => {
				await h.mount(name, { label: true, description: true, checked: false });
				const box = await h.stage.locator(name === 'Switch' ? '.track' : '.box').boundingBox();
				const lbl = await h.stage.locator('.lbl').boundingBox();
				expect(Math.abs(box!.y - lbl!.y)).toBeLessThan(8);
			});
		});

if (wanted('Checkbox'))
	test('Checkbox hint still renders beside a label', async ({ h }) => {
		await h.mount('Checkbox', { label: true, hint: true, checked: false });
		await expect(h.stage.getByText('Some hint')).toBeVisible();
		await h.mount('Checkbox', { hint: true, children: false, checked: false }, { props: { 'aria-label': 'x' } });
		await expect(h.stage.getByText('Some hint')).toHaveCount(0);
	});

// ───────────────────────────── #94 16px field text on touch screens
if (wanted('Input'))
	test.describe('touch field text size', () => {
		const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;
		const fieldNames = ['Input', 'Textarea', 'NumberInput', 'Combobox', 'MultiSelect', 'TagInput', 'DatePicker', 'TimePicker', 'DateRangePicker', 'DurationInput', 'ColorPicker', 'Select'];

		const start: Record<string, unknown> = { Input: '', Textarea: '', NumberInput: 5, Combobox: '', MultiSelect: [], TagInput: [], DatePicker: '', TimePicker: '', DateRangePicker: { start: '', end: '' }, DurationInput: 5400, ColorPicker: '#ff0000' };
		const fontSize = (loc: any) => loc.evaluate((e: Element) => parseFloat(getComputedStyle(e).fontSize));

		test('every editable field is at least 16px on a coarse pointer, and a fine pointer is unchanged', async ({ browser, h }) => {
			// fine pointer: 14px, as before
			await h.mount('Input', { value: '' }, { props: { 'aria-label': 'x' } });
			expect(await fontSize(h.stage.locator('input'))).toBe(14);
			await h.mount('Select', { searchable: true, value: 'a' });
			expect(await fontSize(h.stage.locator('.trigger'))).toBe(14);

			const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 500, height: 700 } });
			const page = await ctx.newPage();
			await page.goto(`${base}/__harness`);
			await page.locator('#stage[data-ready="true"]').waitFor();
			const mount = (n: string, c: object = {}, o: object = {}) => page.evaluate(([a, b, d]) => (window as any).__h.mount(a, b, d), [n, c, o] as const);
			const px = (sel: string) => page.locator(`#stage ${sel}`).first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
			expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);

			for (const n of fieldNames.filter((x) => x !== 'Select')) {
				await mount(n, { value: start[n], units: 'hm', min: 0 }, { props: { 'aria-label': 'f', label: 'f' } });
				const sel = n === 'Textarea' ? 'textarea' : 'input';
				expect(await px(sel), n).toBeGreaterThanOrEqual(16);
			}
			// sm-sized Input inherits a 12px size but still gets 16px
			await mount('Input', { size: 'sm', value: '' }, { props: { 'aria-label': 'f' } });
			expect(await px('input')).toBeGreaterThanOrEqual(16);

			// the Select trigger, its search box and a neighbouring Input match
			await mount('Select', { searchable: true, value: 'a' });
			expect(await px('.trigger')).toBeGreaterThanOrEqual(16);
			await page.locator('#stage .trigger').click();
			expect(await px('.filter input')).toBeGreaterThanOrEqual(16);

			await mount('InputGroup', {});
			const inputPx = await px('input');
			expect(inputPx).toBeGreaterThanOrEqual(16);
			await ctx.close();
		});

		test('an Input and a Select side by side use the same text size on touch', async ({ browser }) => {
			const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 500, height: 700 } });
			const page = await ctx.newPage();
			await page.goto(`${base}/__harness`);
			await page.locator('#stage[data-ready="true"]').waitFor();
			await page.evaluate(() => (window as any).__h.mount('InputGroup', {}, {}));
			const input = await page.locator('#stage input').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
			await page.evaluate(() => (window as any).__h.mount('Select', { searchable: false, value: 'a' }, {}));
			const sel = await page.locator('#stage .trigger').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
			expect(input).toBe(sel);
			expect(input).toBe(16);
			await ctx.close();
		});

		test('the floor follows --tr-text-input-min and never shrinks larger text', async ({ h }) => {
			await h.mount('Input', { value: '' }, { props: { 'aria-label': 'x' } });
			const input = h.stage.locator('input');
			await h.page.evaluate(() => document.documentElement.style.setProperty('--tr-text-input-min', '18px'));
			expect(await fontSize(input)).toBe(18);
			await h.page.evaluate(() => document.documentElement.style.setProperty('--tr-text-input-min', '10px'));
			expect(await fontSize(input)).toBe(14);
			await h.page.evaluate(() => document.documentElement.style.removeProperty('--tr-text-input-min'));
		});

		test('EditableText editors follow the floor', async ({ h }) => {
			await h.mount('EditableText', { value: 'hello' }, {});
			await h.stage.locator('.view').click();
			expect(await fontSize(h.stage.locator('.ed'))).toBe(14);
			await h.page.evaluate(() => document.documentElement.style.setProperty('--tr-text-input-min', '16px'));
			expect(await fontSize(h.stage.locator('.ed'))).toBe(16);
			await h.page.evaluate(() => document.documentElement.style.removeProperty('--tr-text-input-min'));
		});
	});

// ───────────────────────────── #95 FloatingPanel padding
if (wanted('FloatingPanel'))
	test.describe('FloatingPanel padding', () => {
		const pad = (h: Harness) => h.stage.locator('.body').first().evaluate((e) => getComputedStyle(e).paddingTop + ' ' + getComputedStyle(e).paddingLeft);
		test('md is the default 12px, sm 4px, none 0', async ({ h }) => {
			await h.mount('FloatingPanel', { anchor: 'top-left', title: true, toggle: 'never', open: true, count: 1 });
			expect(await pad(h)).toBe('12px 12px');
			await expect(h.stage.locator('.body').first()).toHaveAttribute('data-padding', 'md');
			await h.mount('FloatingPanel', { anchor: 'top-left', title: true, toggle: 'never', open: true, count: 1, padding: 'sm' });
			expect(await pad(h)).toBe('4px 4px');
			await h.mount('FloatingPanel', { anchor: 'top-left', title: true, toggle: 'never', open: true, count: 1, padding: 'none' });
			expect(await pad(h)).toBe('0px 0px');
		});
		test('with no padding the content reaches the surface edge and the header keeps its spacing', async ({ h }) => {
			await h.mount('FloatingPanel', { anchor: 'top-left', title: false, toggle: 'never', open: true, count: 1, padding: 'none' });
			const s = await h.stage.locator('.surface').boundingBox();
			const b = await h.stage.getByTestId('fp-btn-0').boundingBox();
			expect(b!.x - s!.x).toBeLessThanOrEqual(1);
			await h.mount('FloatingPanel', { anchor: 'top-left', title: true, toggle: 'never', open: true, count: 1, padding: 'none' });
			expect(await h.stage.locator('header').first().evaluate((e) => getComputedStyle(e).paddingLeft)).toBe('12px');
		});
	});

// ───────────────────────────── #182 Button collapseLabelBelow
if (wanted('Button'))
	test.describe('Button collapseLabelBelow', () => {
		const btn = (h: Harness) => h.stage.getByTestId('cb');
		const mountIt = (h: Harness, props: Record<string, unknown> = {}, combo: Record<string, unknown> = { label: true, icon: true }) =>
			h.mount('Button', combo, { props: { collapseLabelBelow: 640, 'data-testid': 'cb', ...props } });
		const width = async (h: Harness) => (await btn(h).boundingBox())!.width;
		const labelBox = (h: Harness) => btn(h).locator('.label').evaluate((el) => { const r = el.getBoundingClientRect(); return [r.width, r.height]; });

		test('wide viewport: label shown, normal width', async ({ h }) => {
			await h.page.setViewportSize({ width: 900, height: 700 });
			await mountIt(h);
			expect((await labelBox(h))[0]).toBeGreaterThan(10);
			expect(await width(h)).toBeGreaterThan(60);
		});

		test('narrow viewport: label hidden, width shrinks, accessible name and title kept', async ({ h }) => {
			await h.page.setViewportSize({ width: 900, height: 700 });
			await mountIt(h);
			const wide = await width(h);
			await h.page.setViewportSize({ width: 500, height: 700 });
			expect(await width(h)).toBeLessThan(wide - 20);
			expect((await labelBox(h))[0]).toBeLessThanOrEqual(1);
			await expect(h.stage.getByRole('button', { name: 'Label' })).toBeVisible();
			await expect(btn(h)).toHaveAttribute('aria-label', 'Label');
			await expect(btn(h)).toHaveAttribute('title', 'Label');
			await h.page.setViewportSize({ width: 900, height: 700 });
			await expect(h.stage.getByRole('button', { name: 'Label' })).toBeVisible();
		});

		test('native title tooltip attribute exists on the collapsed link button', async ({ h }) => {
			await mountIt(h, {}, { label: true, icon: true, href: true });
			await expect(h.stage.locator('a[data-testid="cb"]')).toHaveAttribute('title', 'Label');
		});

		test('true uses the 640px default', async ({ h }) => {
			await h.page.setViewportSize({ width: 700, height: 700 });
			await mountIt(h, { collapseLabelBelow: true });
			expect((await labelBox(h))[0]).toBeGreaterThan(10);
			await h.page.setViewportSize({ width: 600, height: 700 });
			expect((await labelBox(h))[0]).toBeLessThanOrEqual(1);
			await expect(btn(h)).toHaveAttribute('aria-label', 'Label');
		});

		test('MenuButton and SplitButton pass it through', async ({ h }) => {
			await h.page.setViewportSize({ width: 900, height: 700 });
			await h.mount('MenuButton', { icon: true }, { props: { collapseLabelBelow: 640 } });
			const mb = h.stage.getByTestId('mb');
			const wide = (await mb.boundingBox())!.width;
			await h.mount('SplitButton', { icon: true }, { props: { collapseLabelBelow: 640 } });
			const action = h.stage.locator('.tr-split-action');
			const wideSplit = (await action.boundingBox())!.width;
			await h.page.setViewportSize({ width: 500, height: 700 });
			await expect(action).toHaveAttribute('aria-label', 'Run');
			expect((await action.boundingBox())!.width).toBeLessThan(wideSplit - 20);
			await h.mount('MenuButton', { icon: true }, { props: { collapseLabelBelow: 640 } });
			expect((await mb.boundingBox())!.width).toBeLessThan(wide - 20);
			await expect(mb).toHaveAttribute('aria-label', 'Actions');
		});

		test('an explicit aria-label and title are respected', async ({ h }) => {
			await h.page.setViewportSize({ width: 500, height: 700 });
			await mountIt(h, { 'aria-label': 'Custom', title: 'Tip' });
			await expect(btn(h)).toHaveAttribute('aria-label', 'Custom');
			await expect(btn(h)).toHaveAttribute('title', 'Tip');
		});

		test('ignored without an icon or without a label', async ({ h }) => {
			await h.page.setViewportSize({ width: 500, height: 700 });
			await mountIt(h, {}, { label: true, icon: false });
			expect((await labelBox(h))[0]).toBeGreaterThan(10);
			await expect(btn(h)).not.toHaveAttribute('title');
			await mountIt(h, {}, { label: false, icon: true });
			await expect(btn(h)).toHaveAttribute('aria-label', 'Action');
			await expect(btn(h)).not.toHaveAttribute('title');
		});
	});
