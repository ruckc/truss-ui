import { test, expect } from './fixtures';
import { wanted } from './helpers';

if (wanted('Icon'))
	test.describe('Icon · strokeWidth', () => {
		const def = (extra: Record<string, unknown> = {}) => ({ path: '<circle cx="8" cy="8" r="5"/>', ...extra });
		const mount = (h: any, name: unknown, props: Record<string, unknown> = {}) =>
			h.mount('Icon', { name: 'plus', size: 16, title: false }, { props: { name, ...props } });
		const sw = async (h: any) => Number(await h.stage.locator('svg.tr-icon').getAttribute('stroke-width'));
		const computed = async (h: any) => h.stage.locator('svg.tr-icon > *').first().evaluate((el: Element) => parseFloat(getComputedStyle(el).strokeWidth));

		test('def strokeWidth scales with size (viewBox 16) and stays non-scaling', async ({ h }) => {
			for (const [size, want] of [[16, 1], [32, 2], [64, 4], [8, 0.75]] as const) {
				await mount(h, def({ strokeWidth: 1 }), { size });
				expect(await sw(h)).toBeCloseTo(want, 5);
			}
			await mount(h, def({ strokeWidth: 1.5 }), { size: 32 });
			expect(await computed(h)).toBeCloseTo(3, 1);
			expect(await h.stage.locator('svg.tr-icon circle').evaluate((el: Element) => getComputedStyle(el).vectorEffect)).toBe('non-scaling-stroke');
		});

		test('the prop overrides the def, which overrides the default; invalid values are ignored', async ({ h }) => {
			await mount(h, def({ strokeWidth: 1 }), { size: 32, strokeWidth: 3 });
			expect(await sw(h)).toBe(6);
			await mount(h, 'plus', { size: 32, strokeWidth: 0.5 });
			expect(await sw(h)).toBe(1);
			await mount(h, def({ strokeWidth: 1 }), { size: 32, strokeWidth: 0 });
			expect(await sw(h)).toBe(2);
			await mount(h, def({ strokeWidth: -1 }), { size: 32 });
			expect(await sw(h)).toBe(2.5);
		});

		test('defaults are unchanged when neither is set', async ({ h }) => {
			for (const [size, want] of [[16, 1.5], [20, 1.875], [8, 1.25], [64, 2.5]] as const) {
				await mount(h, 'plus', { size });
				expect(await sw(h)).toBe(want);
				await mount(h, def(), { size });
				expect(await sw(h)).toBe(want);
			}
		});

		test('non-16 viewBox scales by the viewBox width', async ({ h }) => {
			await mount(h, def({ viewBox: '0 0 24 24', strokeWidth: 2 }), { size: 24 });
			expect(await sw(h)).toBe(2);
			await mount(h, def({ viewBox: '0 0 24 24', strokeWidth: 2 }), { size: 48 });
			expect(await sw(h)).toBe(4);
			await mount(h, def({ viewBox: '0,0,32,32', strokeWidth: 2 }), { size: 16 });
			expect(await sw(h)).toBe(1);
			// malformed viewBox falls back to a 16-unit width
			await mount(h, def({ viewBox: 'bad', strokeWidth: 1 }), { size: 32 });
			expect(await sw(h)).toBe(2);
			// and the rendered box is the 16-unit one, so the browser never sees the malformed value
			await expect(h.stage.locator('svg.tr-icon')).toHaveAttribute('viewBox', '0 0 16 16');
			await mount(h, def({ viewBox: '0 0 0 16', strokeWidth: 1 }), { size: 32 });
			await expect(h.stage.locator('svg.tr-icon')).toHaveAttribute('viewBox', '0 0 16 16');
		});

		test('snippet icons are unaffected', async ({ h }) => {
			await h.mount('Icon', { kind: 'snippet', size: 20, title: false }, { props: { strokeWidth: 3 } });
			await expect(h.stage.locator('svg.tr-icon')).toHaveCount(0);
			await expect(h.stage.locator('.tr-icon-custom')).toHaveCount(1);
		});

		test("'match' gives the built-in on-screen stroke whatever the viewBox", async ({ h }) => {
			const vb24 = def({ viewBox: '0 0 24 24', path: '<circle cx="12" cy="12" r="8"/>' });
			for (const size of [12, 16, 24, 32]) {
				await mount(h, 'plus', { size });
				const builtin = await computed(h);
				await mount(h, vb24, { size, strokeWidth: 'match' });
				expect(await sw(h)).toBe(Math.min(2.5, Math.max(1.25, (size * 1.5) / 16)));
				expect(await computed(h)).toBeCloseTo(builtin, 2);
				// the def-level value works too, and a plain 2 in a 24-unit box is thinner (the bug being fixed)
				await mount(h, { ...vb24, strokeWidth: 'match' }, { size });
				expect(await computed(h)).toBeCloseTo(builtin, 2);
			}
			await mount(h, vb24, { size: 16, strokeWidth: 2 });
			expect(await computed(h)).toBeCloseTo(1.33, 1);
		});
	});
