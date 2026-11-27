import { test, expect } from './fixtures';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { labelOf } from '../src/harness/combos';
import { specs } from '../src/harness/specs';
import { sample, wanted } from './helpers';
import { pngDiff } from './png';

/**
 * #288 pixel identity of the `classic` theme.
 *
 * 1. Always on: a representative set of mounts renders pixel-for-pixel the same with no theme, with `data-truss-theme="classic"`
 *    and with `data-truss-theme="unknown"` (an unknown name falls back to the defaults), in light and dark.
 * 2. Opt-in before/after check of a refactor (the evidence that the theme hooks change nothing):
 *      PIXEL_DIR=/tmp/px PIXEL_MODE=write   npx playwright test theme-pixels   # on the old code: writes the baseline
 *      PIXEL_DIR=/tmp/px PIXEL_MODE=compare npx playwright test theme-pixels   # on the new code: every PNG must match
 *    It screenshots up to three sampled combinations of every harness component, at 1x, in light and dark.
 *    Components whose rendering is not deterministic between two runs (live clocks, media, canvases) are listed in UNSTABLE.
 */

/**
 * Components whose screenshot changes between two runs of the SAME code (measured by comparing two baseline runs), so a comparison
 * says nothing: Monaco loads asynchronously (CodeEditor, CodeTabs) and the graph layout settles over frames (Graph). Add more with
 * PIXEL_UNSTABLE=A,B.
 */
const UNSTABLE = new Set<string>(['CodeEditor', 'CodeTabs', 'Graph', ...(process.env.PIXEL_UNSTABLE ?? '').split(',').map((s) => s.trim()).filter(Boolean)]);

/**
 * Rasterisation noise, measured by comparing two runs of the SAME code: anti-aliased corner pixels one or two levels off (they can
 * persist across re-mounts), a few pixels on the stage edge off by up to 17 levels (EventCalendar, PasswordInput), and a lone
 * pixel off by up to ~65 levels (Text on the stage edge, ChatThread).
 * A real change (a radius, a colour, a font, a shadow, a size) moves far more pixels by far more levels.
 */
const isNoise = (d: { pixels: number; maxDelta: number }) => d.maxDelta <= 2 || d.pixels <= 3 || (d.pixels <= 40 && d.maxDelta <= 17);

/** The always-on set: one or two of each family of surfaces the hooks touch (shape, elevation, type, states, charts). */
const REPRESENTATIVE = ['Button', 'Badge', 'Tag', 'Avatar', 'Input', 'Select', 'Checkbox', 'Switch', 'SegmentedControl', 'Tabs', 'Card', 'Dialog', 'Menu', 'Tooltip', 'DataTable', 'Table', 'NavList', 'Breadcrumbs', 'Stat', 'Alert', 'Toaster', 'BarChart', 'LineChart'];

/** A settled screenshot: web fonts loaded, finite transitions and animations finished, two frames painted. */
async function shot(h: { page: import('@playwright/test').Page }) {
	await h.page.evaluate(async () => {
		await document.fonts.ready;
		const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
		await Promise.race([Promise.all(finite.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 1500))]);
		await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
	});
	return h.page.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
}

const setTruss = (h: { page: import('@playwright/test').Page }, name: string | null) =>
	h.page.evaluate((n) => { if (n == null) delete document.documentElement.dataset.trussTheme; else document.documentElement.dataset.trussTheme = n; }, name);

test.describe('classic is the default look', () => {
	for (const mode of ['light', 'dark'] as const) {
		test(`no theme, data-truss-theme="classic" and an unknown theme render identically (${mode})`, async ({ h }) => {
			test.setTimeout(120_000);
			await h.theme(mode);
			for (const name of REPRESENTATIVE.filter((n) => specs[n])) {
				const combo = sample(name)[0];
				await h.mount(name, combo);
				await setTruss(h, null);
				const none = await shot(h);
				await setTruss(h, 'classic');
				expect(pngDiff(await shot(h), none), `${name} ${labelOf(combo)} under classic`).toEqual({ pixels: 0, maxDelta: 0 });
				await setTruss(h, 'no-such-theme');
				expect(pngDiff(await shot(h), none), `${name} ${labelOf(combo)} under an unknown theme`).toEqual({ pixels: 0, maxDelta: 0 });
				await setTruss(h, null);
			}
		});
	}
});

const DIR = process.env.PIXEL_DIR;
const MODE = process.env.PIXEL_MODE;

test.describe('before/after pixel identity (PIXEL_DIR)', () => {
	test.skip(!DIR || (MODE !== 'write' && MODE !== 'compare'), 'set PIXEL_DIR and PIXEL_MODE=write|compare');
	for (const name of Object.keys(specs)) {
		if (!wanted(name) || UNSTABLE.has(name)) continue;
		const all = sample(name);
		const picks = [...new Set([0, Math.floor(all.length / 2), all.length - 1])].filter((i) => i >= 0 && i < all.length);
		test(name, async ({ h }) => {
			test.setTimeout(120_000);
			const diffs: string[] = [];
			for (const mode of ['light', 'dark'] as const) {
				await h.theme(mode);
				for (const i of picks) {
					await h.mount(name, all[i]);
					await h.settle(80);
					const png = await shot(h);
					const file = join(DIR!, `${name}-${mode}-${i}.png`);
					if (MODE === 'write') { mkdirSync(DIR!, { recursive: true }); writeFileSync(file, png); continue; }
					if (!existsSync(file)) { diffs.push(`${file}: no baseline`); continue; }
					// rasterisation is not perfectly deterministic (see isNoise): a real mismatch is re-mounted and re-shot up to three
					// times, and only a difference that persists counts
					const base = readFileSync(file);
					let cur = png;
					let d = pngDiff(base, cur);
					for (let attempt = 0; attempt < 3 && !isNoise(d); attempt++) {
						await h.mount(name, all[i]);
						await h.settle(250);
						cur = await shot(h);
						d = pngDiff(base, cur);
					}
					if (!isNoise(d)) { diffs.push(`${name} ${mode} #${i} ${labelOf(all[i])}: ${d.pixels} px differ, up to ${d.maxDelta} levels`); writeFileSync(file.replace(/\.png$/, '.actual.png'), cur); }
				}
			}
			expect(diffs, 'screenshots that differ from the baseline').toEqual([]);
		});
	}
});
