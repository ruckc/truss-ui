import { test, expect } from './fixtures';

const MARK = 'rgb(1, 2, 3)';
const SEC = 'rgb(4, 5, 6)';

const textColor = (loc: any) => loc.evaluate((el: Element) => getComputedStyle(el).color);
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
		await h.mount('Button', { intent: 'primary', variant: 'filled', size: 'md', label: true });
		const b = h.stage.locator('button').first();
		const read = () => b.evaluate((el) => { const s = getComputedStyle(el); return [s.color, s.backgroundColor]; });
		const before = await read();
		await setTokens(h, { '--tr-primary-text': MARK });
		expect(await read()).toEqual(before);
	});

	test('by default the text tokens are unset and text uses the fill colour', async ({ h }) => {
		await h.mount('Link', { href: 'internal' });
		const v = await h.stage.evaluate((el) => { const s = getComputedStyle(el); return [s.getPropertyValue('--tr-primary-text'), s.getPropertyValue('--tr-secondary-text')]; });
		expect(v).toEqual(['', '']);
		expect(await textColor(h.stage.locator('a').first())).toBe('rgb(31, 95, 191)');
	});
});
