import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
const root = (h: Harness) => h.stage.locator('.tr-pb');
const style = (h: Harness) => root(h).evaluate((el) => { const c = getComputedStyle(el); return { bg: c.backgroundColor, fg: c.color, bw: c.borderTopWidth, bc: c.borderTopColor, h: c.height, w: c.width, r: c.borderTopLeftRadius, ff: c.fontFamily, fs: c.fontSize, fw: c.fontWeight }; });
const logoFill = (h: Harness) => root(h).locator('svg path, svg rect').first().evaluate((el) => getComputedStyle(el).fill);

type Pal = readonly [string, string | null, string];
type Def = {
	id: string; name: string;
	text: Record<'signin' | 'signup' | 'continue', string>;
	themes: Record<'light' | 'dark' | 'neutral', Pal>;
	auto: { light: Pal; dark: Pal };
	height: number; radius: number; font: RegExp; weight: string; size: string; pill: boolean;
	logo: { light: string; dark: string };
};
const defs: Def[] = [
	{
		id: 'microsoft', name: 'Microsoft',
		text: { signin: 'Sign in with Microsoft', signup: 'Sign in with Microsoft', continue: 'Sign in with Microsoft' },
		themes: { light: ['#FFFFFF', '#8C8C8C', '#5E5E5E'], dark: ['#2F2F2F', null, '#FFFFFF'], neutral: ['#FFFFFF', '#8C8C8C', '#5E5E5E'] },
		auto: { light: ['#FFFFFF', '#8C8C8C', '#5E5E5E'], dark: ['#2F2F2F', null, '#FFFFFF'] },
		height: 41, radius: 0, font: /^"?Segoe UI/, weight: '600', size: '15px', pill: false, logo: { light: '#f25022', dark: '#f25022' }
	},
	{
		id: 'apple', name: 'Apple',
		text: { signin: 'Sign in with Apple', signup: 'Sign up with Apple', continue: 'Continue with Apple' },
		themes: { light: ['#FFFFFF', '#000000', '#000000'], dark: ['#000000', null, '#FFFFFF'], neutral: ['#FFFFFF', '#000000', '#000000'] },
		auto: { light: ['#000000', null, '#FFFFFF'], dark: ['#FFFFFF', null, '#000000'] },
		height: 44, radius: 6, font: /^-apple-system/, weight: '500', size: '19px', pill: true, logo: { light: '#000000', dark: '#FFFFFF' }
	},
	{
		id: 'facebook', name: 'Facebook',
		text: { signin: 'Login with Facebook', signup: 'Continue with Facebook', continue: 'Continue with Facebook' },
		themes: { light: ['#1877F2', null, '#FFFFFF'], dark: ['#000000', null, '#FFFFFF'], neutral: ['#1877F2', null, '#FFFFFF'] },
		auto: { light: ['#1877F2', null, '#FFFFFF'], dark: ['#1877F2', null, '#FFFFFF'] },
		height: 40, radius: 4, font: /^Helvetica/, weight: '600', size: '14px', pill: true, logo: { light: '#FFFFFF', dark: '#FFFFFF' }
	},
	{
		id: 'github', name: 'GitHub',
		text: { signin: 'Sign in with GitHub', signup: 'Sign up with GitHub', continue: 'Continue with GitHub' },
		themes: { light: ['#FFFFFF', '#D1D9E0', '#1F2328'], dark: ['#24292F', null, '#FFFFFF'], neutral: ['#F6F8FA', '#D1D9E0', '#1F2328'] },
		auto: { light: ['#FFFFFF', '#D1D9E0', '#1F2328'], dark: ['#24292F', null, '#FFFFFF'] },
		height: 40, radius: 6, font: /^-apple-system/, weight: '500', size: '14px', pill: true, logo: { light: '#000000', dark: '#FFFFFF' }
	}
];

const expectPal = (s: Awaited<ReturnType<typeof style>>, [bg, bc, fg]: Pal) => {
	expect(s.bg).toBe(rgb(bg));
	expect(s.fg).toBe(rgb(fg));
	if (bc) { expect(s.bw).toBe('1px'); expect(s.bc).toBe(rgb(bc)); } else expect(s.bw).toBe('0px');
};

if (wanted('ProviderButton'))
	for (const d of defs)
		test.describe(`ProviderButton ${d.id} (#185)`, () => {
			for (const theme of ['light', 'dark', 'neutral'] as const)
				test(`${theme} theme uses the ${d.name} colours`, async ({ h }) => {
					await h.mount('ProviderButton', { provider: d.id, theme });
					expectPal(await style(h), d.themes[theme]);
				});

			test('auto follows the truss colour scheme', async ({ h }) => {
				await h.mount('ProviderButton', { provider: d.id, theme: 'auto' });
				await h.theme('light');
				expectPal(await style(h), d.auto.light);
				await h.theme('dark');
				expectPal(await style(h), d.auto.dark);
			});

			test('has the guideline size and font', async ({ h }) => {
				await h.mount('ProviderButton', { provider: d.id, shape: 'rectangular' });
				const s = await style(h);
				expect(s.h).toBe(`${d.height}px`);
				expect(s.r).toBe(`${d.radius}px`);
				expect(s.ff).toMatch(d.font);
				expect(s.fw).toBe(d.weight);
				expect(s.fs).toBe(d.size);
			});

			test(`pill ${d.pill ? 'is rounded' : 'falls back to rectangular'}`, async ({ h }) => {
				await h.mount('ProviderButton', { provider: d.id, shape: 'pill' });
				const s = await style(h);
				await expect(root(h)).toHaveAttribute('data-shape', d.pill ? 'pill' : 'rectangular');
				if (d.pill) expect(parseFloat(s.r)).toBeGreaterThanOrEqual(d.height / 2); else expect(s.r).toBe('0px');
				await h.mount('ProviderButton', { provider: d.id, shape: 'pill', iconOnly: true });
				const i = await style(h);
				expect(i.w).toBe(`${d.height}px`); expect(i.h).toBe(`${d.height}px`);
				if (d.pill) expect(parseFloat(i.r)).toBeGreaterThanOrEqual(d.height / 2); else expect(i.r).toBe('0px');
			});

			for (const text of ['signin', 'signup', 'continue'] as const)
				test(`text ${text} reads "${d.text[text]}" and names the control`, async ({ h }) => {
					const wording = d.text[text];
					await h.mount('ProviderButton', { provider: d.id, text });
					await expect(root(h)).toHaveText(wording);
					await expect(h.stage.getByRole('button', { name: wording, exact: true })).toBeVisible();
					await h.mount('ProviderButton', { provider: d.id, text, href: true });
					await expect(h.stage.getByRole('link', { name: wording, exact: true })).toHaveAttribute('href', '#go');
					await expect(h.stage.locator('button')).toHaveCount(0);
					await h.mount('ProviderButton', { provider: d.id, text, iconOnly: true });
					await expect(root(h)).toHaveText('');
					await expect(root(h)).toHaveAttribute('aria-label', wording);
					await expect(root(h)).toHaveAttribute('data-provider', d.id);
					await expect(h.stage.getByRole('button', { name: wording, exact: true })).toBeVisible();
					await h.mount('ProviderButton', { provider: d.id, text, iconOnly: true, href: true });
					await expect(h.stage.getByRole('link', { name: wording, exact: true })).toBeVisible();
				});

			test('the logo takes the button colour only where the guidelines allow black or white', async ({ h }) => {
				await h.mount('ProviderButton', { provider: d.id, theme: 'light' });
				expect(await logoFill(h)).toBe(rgb(d.logo.light));
				await h.mount('ProviderButton', { provider: d.id, theme: 'dark' });
				expect(await logoFill(h)).toBe(rgb(d.logo.dark));
			});

			for (const state of ['loading', 'disabled'] as const)
				test(`${state} leaves the logo unaltered`, async ({ h }) => {
					for (const theme of ['light', 'dark'] as const) {
						const logo = () => root(h).locator('svg').evaluate((el) => el.outerHTML.replace(/_[\w:-]+/g, '_') + getComputedStyle(el).opacity + getComputedStyle(el).filter + getComputedStyle(el.querySelector('path, rect')!).fill);
						await h.mount('ProviderButton', { provider: d.id, theme });
						const before = await logo();
						await h.mount('ProviderButton', { provider: d.id, theme, [state]: true });
						expect(await logo()).toBe(before);
						await expect(root(h)).toBeDisabled();
						if (state === 'loading') await expect(root(h)).toHaveAttribute('aria-busy', 'true'); else await expect(root(h)).not.toHaveAttribute('aria-busy');
						await expect(root(h)).toHaveText(d.text.signin);
					}
				});

			test('a disabled or loading link becomes a button', async ({ h }) => {
				await h.mount('ProviderButton', { provider: d.id, href: true, disabled: true });
				await expect(h.stage.locator('a')).toHaveCount(0);
				await expect(root(h)).toBeDisabled();
				await h.mount('ProviderButton', { provider: d.id, href: true, loading: true });
				await expect(h.stage.locator('a')).toHaveCount(0);
			});
		});

if (wanted('ProviderButton'))
	test.describe('ProviderButton custom providers (#185)', () => {
		test('a spec object sets wording, colours, font, radius, height and falls back to its first shape', async ({ h }) => {
			await h.mount('ProviderButton', { provider: 'acme', theme: 'dark', shape: 'pill' });
			const s = await style(h);
			expect(s.bg).toBe(rgb('#431407')); expect(s.fg).toBe(rgb('#FFEDD5')); expect(s.bc).toBe(rgb('#FB923C'));
			expect(s.h).toBe('36px'); expect(s.r).toBe('2px'); expect(s.ff).toMatch(/^Georgia/); expect(s.fw).toBe('700');
			await expect(root(h)).toHaveAttribute('data-provider', 'acme');
			await expect(root(h)).toHaveText('Log in with Acme SSO');
		});
		test('a spec object has three wordings, a snippet logo and neutral falls back to light', async ({ h }) => {
			await h.mount('ProviderButton', { provider: 'acme', theme: 'neutral', text: 'signup' });
			await expect(root(h)).toHaveText('Register with Acme SSO');
			expect((await style(h)).bg).toBe(rgb('#FFF7ED'));
			await expect(root(h).locator('svg.acme-logo')).toHaveCount(1);
			const box = await root(h).locator('.logo').boundingBox();
			expect(box!.width).toBe(20);
			await h.mount('ProviderButton', { provider: 'acme', text: 'continue', iconOnly: true });
			await expect(root(h)).toHaveAttribute('aria-label', 'Go on with Acme SSO');
			await expect(root(h).locator('svg.acme-logo')).toHaveCount(1);
		});
		test('a registered id works and an icon-name logo renders; a string label serves every wording', async ({ h }) => {
			for (const text of ['signin', 'signup', 'continue'] as const) {
				await h.mount('ProviderButton', { provider: 'okta', text });
				await expect(root(h)).toHaveText('Sign in with Okta');
			}
			await expect(root(h).locator('svg')).toHaveCount(1);
			await h.mount('ProviderButton', { provider: 'okta', theme: 'dark' });
			expect((await style(h)).bg).toBe(rgb('#00297A'));
			expect((await style(h)).bw).toBe('0px');
		});
		test('a built-in can be tweaked by spreading it', async ({ h }) => {
			await h.mount('ProviderButton', { provider: 'tweaked' });
			await expect(root(h)).toHaveText('Log in with GitHub');
			expect((await style(h)).r).toBe('12px');
		});
		test('an unknown id renders a text-only button named after it', async ({ h }) => {
			await h.mount('ProviderButton', { provider: 'nope' });
			await expect(root(h)).toHaveText('Sign in with nope');
			await expect(root(h).locator('svg')).toHaveCount(0);
		});
	});
