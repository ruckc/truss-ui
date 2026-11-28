import { test, expect } from './fixtures';

const MARK = 'rgb(1, 2, 3)';
const SEC = 'rgb(4, 5, 6)';

const textColor = (loc: any) => loc.evaluate((el: Element) => getComputedStyle(el).color);
/** The default primary as the page resolves it (classic: rgb(31, 95, 191)); under TRUSS_THEME it is the theme's. */
const primary = (h: any): Promise<string> =>
	h.stage.evaluate((el: HTMLElement) => { const p = document.createElement('i'); p.style.color = 'var(--tr-primary)'; el.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
const setTokens = (h: any, vars: Record<string, string>) =>
	h.stage.evaluate((el: HTMLElement, v: Record<string, string>) => { for (const [k, x] of Object.entries(v)) el.style.setProperty(k, x); }, vars);

test.describe('text colour role tokens', () => {
	test('--tr-primary-text recolours Link', async ({ h }) => {
		await h.mount('Link', { href: 'internal' });
		const a = h.stage.locator('a').first();
		const before = await textColor(a);
		await setTokens(h, { '--tr-primary-text': MARK });
		expect(await textColor(a)).toBe(MARK);
		expect(before).not.toBe(MARK);
	});

	test('unset, text follows --tr-primary re-themed on a subtree (Link, outlined Button)', async ({ h }) => {
		await h.mount('Link', { href: 'internal' });
		await setTokens(h, { '--tr-primary': MARK });
		expect(await textColor(h.stage.locator('a').first())).toBe(MARK);
		await h.mount('Button', { variant: 'outlined', intent: 'primary', size: 'md', label: true });
		await setTokens(h, { '--tr-primary': MARK });
		expect(await textColor(h.stage.locator('.tr-btn').first())).toBe(MARK);
	});

	test('--tr-primary-text recolours Eyebrow', async ({ h }) => {
		await h.mount('Eyebrow', { tone: 'primary', as: 'p' });
		const eb = h.stage.locator('.eb').first();
		await setTokens(h, { '--tr-primary-text': MARK });
		expect(await textColor(eb)).toBe(MARK);
	});

	test('--tr-primary-text recolours outlined Tag only, not its outline or a tonal Tag', async ({ h }) => {
		await h.mount('Tag', { intent: 'primary', variant: 'outlined', size: 'md' });
		const tag = h.stage.locator('.tag').first();
		const shadow = await tag.evaluate((el) => getComputedStyle(el).boxShadow);
		await setTokens(h, { '--tr-primary-text': MARK });
		expect(await textColor(tag)).toBe(MARK);
		expect(await tag.evaluate((el) => getComputedStyle(el).boxShadow)).toBe(shadow); // outline stays on the fill token
		await h.mount('Tag', { intent: 'primary', variant: 'tonal', size: 'md' });
		await setTokens(h, { '--tr-primary-text': MARK });
		expect(await textColor(h.stage.locator('.tag').first())).not.toBe(MARK);
	});

	test('--tr-secondary-text recolours secondary outlined Tag and Button', async ({ h }) => {
		await h.mount('Tag', { intent: 'secondary', variant: 'outlined', size: 'md' });
		await setTokens(h, { '--tr-secondary-text': SEC, '--tr-primary-text': MARK });
		expect(await textColor(h.stage.locator('.tag').first())).toBe(SEC);
		await h.mount('Button', { intent: 'secondary', variant: 'outlined', size: 'md', label: true });
		await setTokens(h, { '--tr-secondary-text': SEC, '--tr-primary-text': MARK });
		expect(await textColor(h.stage.locator('button').first())).toBe(SEC);
	});

	for (const variant of ['outlined', 'minimal'] as const)
		test(`--tr-primary-text recolours ${variant} Button`, async ({ h }) => {
			await h.mount('Button', { intent: 'primary', variant, size: 'md', label: true });
			const b = h.stage.locator('button').first();
			await setTokens(h, { '--tr-primary-text': MARK });
			expect(await textColor(b)).toBe(MARK);
		});

	test('--tr-primary-text leaves a filled Button untouched', async ({ h }) => {
		// the pointer stays wherever the previous test in this worker left it: park it off the button so hover can't change the background mid-test
		await h.page.mouse.move(1, 1);
		await h.mount('Button', { intent: 'primary', variant: 'filled', size: 'md', label: true });
		const b = h.stage.locator('button').first();
		const read = () => b.evaluate((el) => { const s = getComputedStyle(el); return [s.color, s.backgroundColor]; });
		// colours are transitioned: only compare once no transition is running, or a mid-flight sample differs from the settled value
		const settled = () => b.evaluate((el) => el.getAnimations().length);
		await expect.poll(settled).toBe(0);
		const before = await read();
		await setTokens(h, { '--tr-primary-text': MARK });
		await expect.poll(settled).toBe(0);
		expect(await read()).toEqual(before);
	});

	test('by default the text tokens are unset and text uses the fill colour', async ({ h }) => {
		await h.mount('Link', { href: 'internal' });
		const v = await h.stage.evaluate((el) => { const s = getComputedStyle(el); return [s.getPropertyValue('--tr-primary-text'), s.getPropertyValue('--tr-secondary-text')]; });
		expect(v).toEqual(['', '']);
		expect(await textColor(h.stage.locator('a').first())).toBe(await primary(h));
	});

	const tint = (loc: any) => loc.evaluate((el: Element) => getComputedStyle(el).backgroundColor);

	test('--tr-primary-text recolours the current-page NavLink; its tint stays on --tr-primary', async ({ h }) => {
		await h.mount('NavLink', { current: true });
		const a = h.stage.getByRole('link', { name: /Docs/ });
		const [color0, tint0] = [await textColor(a), await tint(a)];
		expect(color0).toBe(await primary(h)); // neither token set: the default primary
		await setTokens(h, { '--tr-primary-text': MARK });
		await expect.poll(() => textColor(a)).toBe(MARK);
		expect(await tint(a)).toBe(tint0);
		await a.hover();
		await h.page.waitForTimeout(250);
		await expect.poll(() => textColor(a)).toBe(MARK);
	});

	test('a non-current NavLink ignores --tr-primary-text', async ({ h }) => {
		await h.mount('NavLink', { current: false });
		const a = h.stage.getByRole('link', { name: /Docs/ });
		const before = await textColor(a);
		await setTokens(h, { '--tr-primary-text': MARK });
		expect(await textColor(a)).toBe(before);
	});

	test('--tr-primary-text recolours the checked SegmentedControl option', async ({ h }) => {
		await h.mount('SegmentedControl', { labels: true, value: 'a', size: 'md' });
		// a theme may recolour the checked label with --tr-segment-selected-color (Architectural inverts it, #291): `initial` makes
		// the hook guaranteed-invalid here, so the --tr-primary-text fallback under test applies whatever the theme
		await setTokens(h, { '--tr-segment-selected-color': 'initial' });
		const on = h.stage.getByRole('radio', { checked: true });
		await expect.poll(() => textColor(on)).toBe(await primary(h));
		// the raised pill is the sliding indicator once it is measured (#288)
		await expect(h.stage.getByRole('radiogroup')).toHaveAttribute('data-slid', '');
		const pill = () => h.stage.getByRole('radiogroup').evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
		const bg = await pill();
		await setTokens(h, { '--tr-primary-text': MARK });
		await expect.poll(() => textColor(on)).toBe(MARK);
		expect(await pill()).toBe(bg);
	});

	test('--tr-primary-text recolours the hovered Breadcrumbs link', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 3, max: 5, hrefs: true });
		const a = h.stage.getByRole('link').first();
		await a.hover();
		await h.page.waitForTimeout(250);
		expect(await textColor(a)).toBe(await primary(h));
		await setTokens(h, { '--tr-primary-text': MARK });
		await expect.poll(() => textColor(a)).toBe(MARK);
	});

	test('--tr-primary-text recolours the matched text in a Combobox option', async ({ h }) => {
		await h.mount('Combobox', { label: true });
		await h.stage.getByRole('combobox').fill('a');
		const mark = h.page.locator('[role="option"] mark').first();
		await mark.waitFor();
		expect(await textColor(mark)).toBe(await primary(h));
		await setTokens(h, { '--tr-primary-text': MARK });
		await h.page.locator('body').evaluate((b: HTMLElement) => b.style.setProperty('--tr-primary-text', 'rgb(1, 2, 3)'));
		try {
			await expect.poll(() => textColor(mark)).toBe('rgb(1, 2, 3)');
		} finally {
			// <body> outlives the test (the harness page is shared by the worker): a token left on it reaches every later test
			await h.page.locator('body').evaluate((b: HTMLElement) => b.style.removeProperty('--tr-primary-text'));
		}
	});
});
