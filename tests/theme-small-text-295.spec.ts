import { test, expect, type Harness } from './fixtures';

/**
 * #295: small UI text is set in the UI face (--tr-font-sans) under every theme, never the display face, and its word spaces stay
 * open. Architectural's wide Archivo at -0.035em closed them in Tag labels ("1 face found" read "1facefound"). Each component is
 * measured in its own computed font: a probe span appended to the element that sets the font holds 'a b', then 'ab', and the space
 * must add at least 0.18em (Instrument Sans's own space is 0.193em, the narrowest UI face; the bug left Archivo's at 0.165em, which with the wide letters reads as no gap). Classic resolves the display tokens to the UI face, so it passes unchanged (theme-pixels proves the pixels).
 * The themes also clamp --tr-display-tracking to 0 below 16px, so a small heading that still reads it keeps its spaces.
 */

const THEMES = [null, 'architectural', 'tactile', 'expressive'] as const;
const DENSITIES = ['default', 'compact'] as const;

/** [component, combo, the element that sets the label's font, UI face expected (Badge follows the theme's micro-label face)] */
const CASES = [
	['Tag', { intent: 'neutral', variant: 'tonal', size: 'md' }, '.tag', true],
	['ToggleChip', { intent: 'primary', size: 'md', pressed: false }, '.chip', true],
	['NavLink', { current: false }, '.nl', true],
	['BottomNav', { framed: false, items: 4, showBelow: 10000 }, '.lb', true],
	['ListItem', { lead: 'text' }, '.lead', true],
	['Eyebrow', { tone: 'primary', as: 'p' }, '.eb', true],
	['Badge', { intent: 'neutral', dot: true }, '.tr-badge', false]
] as const;

/** A font-family value resolved inside the stage (so the theme on <html> applies), serialized like a computed font-family. */
const face = (h: Harness, value: string) =>
	h.stage.evaluate((el, v) => { const i = document.createElement('i'); el.append(i); i.style.fontFamily = v; const f = getComputedStyle(i).fontFamily; i.remove(); return f; }, value);

/** The extra advance of a space, in em of the element's own font, plus its computed family and letter-spacing. */
const measure = (h: Harness, sel: string) =>
	h.stage.locator(sel).first().evaluate(async (el) => {
		const s = document.createElement('span');
		s.textContent = 'a b';
		el.append(s);
		await document.fonts.ready;
		const spaced = s.getBoundingClientRect().width;
		s.textContent = 'ab';
		const tight = s.getBoundingClientRect().width;
		s.remove();
		const cs = getComputedStyle(el);
		return { gap: (spaced - tight) / parseFloat(cs.fontSize), family: cs.fontFamily, tracking: cs.letterSpacing };
	});

test.describe('#295 small UI text under every theme', () => {
	let before: string | null = null;
	test.beforeEach(async ({ h }) => { before = await h.page.evaluate(() => document.documentElement.getAttribute('data-density')); });
	test.afterEach(async ({ h }) => {
		await h.trussTheme(null);
		await h.page.evaluate((d) => (d ? document.documentElement.setAttribute('data-density', d) : document.documentElement.removeAttribute('data-density')), before);
	});

	for (const theme of THEMES) {
		for (const density of DENSITIES) {
			test(`${theme ?? 'classic'} at ${density} density: word gaps stay open, labels use the UI face`, async ({ h }) => {
				await h.trussTheme(theme);
				await h.page.evaluate((d) => document.documentElement.setAttribute('data-density', d), density);
				for (const [name, combo, sel, ui] of CASES) {
					await h.mount(name, combo);
					const sans = await face(h, 'var(--tr-font-sans)');
					const display = await face(h, 'var(--tr-font-display)');
					const m = await measure(h, sel);
					const where = `${name} (${theme ?? 'classic'}, ${density})`;
					expect(m.gap, `${where}: a space adds ≥ 0.18em`).toBeGreaterThanOrEqual(0.18);
					expect(m.tracking === 'normal' || parseFloat(m.tracking) >= 0, `${where}: tracking ${m.tracking} is not negative`).toBe(true);
					if (ui) expect(m.family, `${where}: UI face`).toBe(sans);
					if (display !== sans) expect(m.family, `${where}: not the display face`).not.toBe(display);
				}
			});
		}

		test(`${theme ?? 'classic'}: display tracking is never negative below 16px, and stays on title-size text`, async ({ h }) => {
			await h.trussTheme(theme);
			await h.mount('Eyebrow', { tone: 'primary', as: 'p' });
			const ls = await h.stage.evaluate((el) => {
				const at = (px: number) => { const d = document.createElement('h4'); d.textContent = 'a b'; d.style.fontSize = `${px}px`; el.append(d); const v = getComputedStyle(d).letterSpacing; d.remove(); return v; };
				return { small: at(14), edge: at(15.9), title: at(40) };
			});
			const n = (v: string) => (v === 'normal' ? 0 : parseFloat(v));
			expect(n(ls.small)).toBeGreaterThanOrEqual(0);
			expect(n(ls.edge)).toBeGreaterThanOrEqual(0);
			// the shipped themes all track their titles tighter; classic leaves them at normal
			if (theme) expect(n(ls.title)).toBeLessThan(0);
			else expect(ls.title).toBe('normal');
		});
	}
});
