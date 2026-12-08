import { test, expect } from './fixtures';

/**
 * A checked Checkbox under the pointer keeps its primary fill (the filled button's hover tint), so the on-primary tick stays legible.
 * The unchecked box's grey hover used to win over the checked fill (higher specificity): a dark tick on dark grey in dark mode, a white
 * tick on light grey in light mode.
 */
const luminance = (rgb: number[]) => {
	const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: number[], b: number[]) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

for (const scheme of ['light', 'dark'] as const) {
	test(`${scheme}: a hovered checked box keeps the tick at 3:1 or more against its fill; an unchecked one still greys`, async ({ h }) => {
		await h.page.emulateMedia({ colorScheme: scheme });
		try {
			await h.mount('Checkbox', { checked: true, label: true });
			const box = h.stage.locator('.box');
			await h.stage.getByText('Label text').hover();
			await h.animations(); // past the background transition
			// both colours resolved to sRGB through a canvas (tokens may be oklch / color-mix)
			const [fill, tick] = await box.evaluate((el) => {
				const cs = getComputedStyle(el);
				const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
				const rgb = (c: string) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)]; };
				return [rgb(cs.backgroundColor), rgb(cs.color)];
			});
			expect(contrast(fill, tick)).toBeGreaterThanOrEqual(3);

			await h.mount('Checkbox', { checked: false, label: true });
			const greyed = await h.stage.locator('.box').evaluate((el) => getComputedStyle(el).backgroundColor);
			await h.stage.getByText('Label text').hover();
			await h.settle(300);
			expect(await h.stage.locator('.box').evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(greyed);
		} finally {
			await h.page.emulateMedia({ colorScheme: null });
		}
	});
}
