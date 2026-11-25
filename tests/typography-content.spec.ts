import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

// ───────────────────────────── Heading
if (wanted('Heading'))
	test.describe('Heading', () => {
		for (const [i, c] of sample('Heading').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Heading', c);
				// semantic level always follows `level`, whatever the visual size
				const el = h.stage.locator(`h${c.level}`);
				await expect(el).toHaveCount(1);
				await expect(h.stage.getByRole('heading', { level: c.level as number })).toHaveText('Heading');
			});
		}
		test('level and size are independent', async ({ h }) => {
			const px = async (combo: Record<string, unknown>) => {
				await h.mount('Heading', combo);
				return h.stage.locator('.hd').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
			};
			const a = await px({ level: 1, size: 'sm' });
			const b = await px({ level: 6, size: '4xl' });
			expect(a).toBeLessThan(b);
			const big = await px({ level: 1, size: 'none' });
			const small = await px({ level: 6, size: 'none' });
			expect(big).toBeGreaterThan(small);
		});
	});

// ───────────────────────────── Text / Eyebrow / Overline
if (wanted('Text'))
	test.describe('Text', () => {
		for (const [i, c] of sample('Text').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Text', c);
				const el = h.stage.locator(c.as as string).first();
				await expect(el).toHaveAttribute('data-tone', c.tone as string);
				await expect(el).toHaveAttribute('data-size', c.size as string);
			});
		}
	});

if (wanted('Eyebrow'))
	test.describe('Eyebrow', () => {
		test('uppercase with tracking', async ({ h }) => {
			await h.mount('Eyebrow', { tone: 'primary', as: 'p' });
			const s = await h.stage.locator('.eb').evaluate((e) => { const c = getComputedStyle(e); return [c.textTransform, c.letterSpacing]; });
			expect(s[0]).toBe('uppercase');
			expect(s[1]).not.toBe('normal');
		});
	});

// ───────────────────────────── Link
if (wanted('Link'))
	test.describe('Link', () => {
		for (const [i, c] of sample('Link').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Link', c);
				const a = h.stage.locator('a');
				const expected = c.external === 'none' || c.external == null ? c.href === 'external' : c.external === true;
				if (expected) {
					await expect(a).toHaveAttribute('target', '_blank');
					await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
					await expect(a.locator('svg')).toHaveCount(1);
					await expect(a).toHaveAccessibleName(c.labels ? 'Read more (s’ouvre dans un nouvel onglet)' : 'Read more (opens in new tab)');
				} else {
					await expect(a).not.toHaveAttribute('target', /.*/);
					await expect(a.locator('svg')).toHaveCount(0);
					await expect(a).toHaveAccessibleName('Read more');
				}
			});
		}
	});

// ───────────────────────────── AspectRatio
if (wanted('AspectRatio'))
	test.describe('AspectRatio', () => {
		const want: Record<string, number> = { none: 16 / 9, '1': 1, '4/3': 4 / 3, '21:9': 21 / 9 };
		for (const [i, c] of sample('AspectRatio').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('AspectRatio', c, { width: 400 });
				const box = await h.stage.locator('.ar').boundingBox();
				expect(box!.width / box!.height).toBeCloseTo(want[String(c.ratio)], 1);
			});
		}
	});

// ───────────────────────────── Image
if (wanted('Image'))
	test.describe('Image', () => {
		for (const [i, c] of sample('Image').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Image', c);
				const frame = h.stage.locator('.ar');
				const before = await frame.boundingBox();
				await expect(frame).toHaveAttribute('data-state', c.src === 'ok' ? 'loaded' : 'error');
				const after = await frame.boundingBox();
				expect(after!.height).toBeCloseTo(before!.height, 1); // no layout shift
				expect(after!.width / after!.height).toBeCloseTo(c.ratio === 1 ? 1 : 16 / 9, 1);
				const img = h.stage.locator('img');
				await expect(img).toHaveAttribute('alt', 'Sample');
				await expect(img).toHaveAttribute('loading', 'lazy');
				await expect(img).toHaveAttribute('data-fit', c.fit as string);
				await expect(h.stage.locator('.ph')).toHaveCount(c.src === 'ok' ? 0 : 1);
				if (c.src !== 'ok' && c.placeholder) await expect(h.stage.getByTestId('ph')).toBeVisible();
			});
		}
	});

// ───────────────────────────── DescriptionList
if (wanted('DescriptionList'))
	test.describe('DescriptionList', () => {
		for (const [i, c] of sample('DescriptionList').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('DescriptionList', c, { width: 320 });
				const n = c.source === 'items' ? 3 : 2;
				await expect(h.stage.locator('dl > dt')).toHaveCount(n);
				await expect(h.stage.locator('dl > dd')).toHaveCount(n);
				await expect(h.stage.locator('dl')).toHaveAttribute('data-layout', c.layout as string);
				// fits a 320px viewport without horizontal overflow
				const over = await h.stage.evaluate((el) => el.scrollWidth - el.clientWidth);
				expect(over).toBeLessThanOrEqual(0);
				if (c.dividers) {
					const bw = await h.stage.locator('dl > dd').first().evaluate((e) => { const s = getComputedStyle(e); const a = getComputedStyle(e, '::after'); return parseFloat(s.borderBottomWidth) + parseFloat(a.borderBottomWidth); });
					expect(bw).toBeGreaterThan(0);
				}
			});
		}
	});
