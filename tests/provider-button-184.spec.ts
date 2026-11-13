import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
const root = (h: Harness) => h.stage.locator('.tr-pb');
const style = (h: Harness) => root(h).evaluate((el) => { const c = getComputedStyle(el); return { bg: c.backgroundColor, fg: c.color, bw: c.borderTopWidth, bc: c.borderTopColor, h: c.height, r: c.borderTopLeftRadius, w: c.width, font: `${c.fontWeight} ${c.fontSize}/${c.lineHeight}`, ff: c.fontFamily }; });

if (wanted('ProviderButton'))
	test.describe('ProviderButton (#184)', () => {
		const themes = { light: ['#FFFFFF', '#747775', '#1F1F1F'], dark: ['#131314', '#8E918F', '#E3E3E3'], neutral: ['#F2F2F2', null, '#1F1F1F'] } as const;

		for (const [theme, [fill, stroke, fg]] of Object.entries(themes))
			test(`${theme} theme uses Google's exact colours`, async ({ h }) => {
				await h.mount('ProviderButton', { theme });
				const s = await style(h);
				expect(s.bg).toBe(rgb(fill));
				expect(s.fg).toBe(rgb(fg));
				if (stroke) { expect(s.bw).toBe('1px'); expect(s.bc).toBe(rgb(stroke)); } else expect(s.bw).toBe('0px');
				expect(s.font).toBe('500 14px/20px');
				expect(s.ff).toMatch(/^Roboto/);
			});

		test('auto follows the truss light and dark mode', async ({ h }) => {
			await h.mount('ProviderButton', { theme: 'auto' });
			await h.theme('light');
			expect((await style(h)).bg).toBe(rgb('#FFFFFF'));
			await h.theme('dark');
			const s = await style(h);
			expect(s.bg).toBe(rgb('#131314'));
			expect(s.fg).toBe(rgb('#E3E3E3'));
			expect(s.bc).toBe(rgb('#8E918F'));
		});

		test('is 40px tall with a 4px or pill radius, and iconOnly is a square or circle', async ({ h }) => {
			await h.mount('ProviderButton', { shape: 'rectangular' });
			let s = await style(h);
			expect(s.h).toBe('40px'); expect(s.r).toBe('4px');
			await h.mount('ProviderButton', { shape: 'pill' });
			s = await style(h);
			expect(s.h).toBe('40px'); expect(parseFloat(s.r)).toBeGreaterThanOrEqual(20);
			await h.mount('ProviderButton', { iconOnly: true, shape: 'rectangular' });
			s = await style(h);
			expect(s.w).toBe('40px'); expect(s.h).toBe('40px'); expect(s.r).toBe('4px');
			await h.mount('ProviderButton', { iconOnly: true, shape: 'pill' });
			s = await style(h);
			expect(s.w).toBe('40px'); expect(parseFloat(s.r)).toBeGreaterThanOrEqual(20);
		});

		test('the logo is 20px with 12px before and 10px after it', async ({ h }) => {
			await h.mount('ProviderButton', { theme: 'light' });
			const m = await root(h).evaluate((el) => {
				const b = el.getBoundingClientRect(), l = el.querySelector('svg')!.getBoundingClientRect(), t = el.querySelector('.label')!.getBoundingClientRect();
				return { w: l.width, left: l.left - b.left, gap: t.left - l.right, right: b.right - t.right };
			});
			expect(m).toEqual({ w: 20, left: 12, gap: 10, right: 12 });
		});

		for (const [text, wording] of [['signin', 'Sign in with Google'], ['signup', 'Sign up with Google'], ['continue', 'Continue with Google']] as const)
			test(`text ${text} reads "${wording}" and names the control`, async ({ h }) => {
				await h.mount('ProviderButton', { text });
				await expect(root(h)).toHaveText(wording);
				await expect(h.stage.getByRole('button', { name: wording, exact: true })).toBeVisible();
				await h.mount('ProviderButton', { text, iconOnly: true });
				await expect(root(h)).toHaveText('');
				await expect(root(h)).toHaveAttribute('aria-label', wording);
				await expect(h.stage.getByRole('button', { name: wording, exact: true })).toBeVisible();
			});

		test('href renders a link, otherwise a button; extra attributes are forwarded', async ({ h }) => {
			await h.mount('ProviderButton', { href: true });
			await expect(h.stage.getByRole('link', { name: 'Sign in with Google' })).toHaveAttribute('href', '#go');
			await expect(h.stage.locator('button')).toHaveCount(0);
			await h.mount('ProviderButton', {});
			await expect(h.stage.locator('a')).toHaveCount(0);
			await expect(root(h)).toHaveAttribute('type', 'button');
			await h.mount('ProviderButton', {}, { props: { 'data-x': '1' } });
			await expect(root(h)).toHaveAttribute('data-x', '1');
			await root(h).click();
			expect((await h.events('click')).length).toBe(1);
		});

		test('shows a focus ring on keyboard focus only', async ({ h }) => {
			await h.mount('ProviderButton', {});
			expect(await root(h).evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none');
			await h.page.keyboard.press('Tab');
			await expect(root(h)).toBeFocused();
			expect(await root(h).evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
		});

		for (const state of ['loading', 'disabled'] as const)
			test(`${state} leaves the logo unaltered`, async ({ h }) => {
				await h.mount('ProviderButton', { theme: 'light' });
				const logo = () => root(h).locator('svg').evaluate((el) => el.outerHTML.replace(/_[\w:-]+/g, '_') + getComputedStyle(el).opacity + getComputedStyle(el).filter);
				const before = await logo();
				await h.mount('ProviderButton', { theme: 'light', [state]: true });
				expect(await logo()).toBe(before);
				await expect(root(h)).toBeDisabled();
				if (state === 'loading') {
					await expect(root(h)).toHaveAttribute('aria-busy', 'true');
					await expect(root(h).locator('.spinner')).toHaveCount(1);
				} else {
					await expect(root(h)).not.toHaveAttribute('aria-busy');
					await expect(root(h).locator('.spinner')).toHaveCount(0);
				}
				await expect(root(h)).toHaveText('Sign in with Google');
			});

		test('a disabled or loading link becomes a button that cannot be activated', async ({ h }) => {
			await h.mount('ProviderButton', { href: true, disabled: true });
			await expect(h.stage.locator('a')).toHaveCount(0);
			await expect(root(h)).toBeDisabled();
			await h.mount('ProviderButton', { href: true, loading: true });
			await expect(h.stage.locator('a')).toHaveCount(0);
		});
	});
