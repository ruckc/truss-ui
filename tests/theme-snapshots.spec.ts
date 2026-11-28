import { test, expect, TRUSS_THEME } from './fixtures';
import { existsSync, readdirSync } from 'node:fs';
import { labelOf } from '../src/harness/combos';
import { sample } from './helpers';

/**
 * Visual snapshots of a theme (#288 CI gate): ~25 representative components, light and dark, compared with `toHaveScreenshot`
 * against baselines in tests/__screenshots__/theme-snapshots.spec.ts/<theme>/<Component>-<scheme>.png.
 *
 * Baselines come from CI's Ubuntu renderer only (WSL and macOS anti-alias text differently), so:
 *  - the spec runs only on CI, or locally with TRUSS_SNAPSHOTS=1 (then it compares against Ubuntu pixels: expect noise on WSL);
 *  - it runs only under a TRUSS_THEME (classic's pixels are pinned by theme-pixels.spec.ts instead);
 *  - a missing baseline SKIPS with a message instead of failing; regenerate them with the "Theme snapshots" workflow
 *    (Actions → Theme snapshots → Run workflow) and `scripts/theme-snapshots.sh <run-id>`, see docs/themes-authoring.md.
 */

/** One per family of theme hooks; the first all-pairs combination of each (deterministic: no clocks, no today's date, no media). */
export const SNAPSHOT_COMPONENTS = [
	'Button', 'Badge', 'Input', 'Select', 'Checkbox', 'Switch', 'Slider', 'SegmentedControl', 'Tabs', 'Card', 'Widget', 'Dialog', 'Drawer',
	'Menu', 'Tooltip', 'Toaster', 'DataTable', 'Navbar', 'PageHeader', 'Breadcrumbs', 'Alert', 'ProgressBar', 'StatTile', 'BarChart',
	'LineChart', 'Tree'
];

/**
 * Tolerance, from the rasterisation noise measured between two runs of the same code (theme-pixels.spec.ts): anti-aliased corner pixels
 * a level or two off, a few stage-edge pixels up to ~17 levels, the odd lone pixel more. `threshold` 0.2 (Playwright's per-pixel YIQ
 * default) absorbs the small deltas; `maxDiffPixels` 60 absorbs the rest. A real change (a radius, a colour, a font, a shadow, a size)
 * moves hundreds to thousands of pixels.
 */
const TOLERANCE = { threshold: 0.2, maxDiffPixels: 60 } as const;

const ENABLED = !!process.env.CI || process.env.TRUSS_SNAPSHOTS === '1';
const DIR = new URL(`./__screenshots__/theme-snapshots.spec.ts/${TRUSS_THEME ?? '_'}/`, import.meta.url);
const HOW = 'generate them with the "Theme snapshots" workflow and commit them with scripts/theme-snapshots.sh (docs/themes-authoring.md, Tests)';

test.describe(`theme snapshots (${TRUSS_THEME ?? 'no TRUSS_THEME'})`, () => {
	test.skip(!TRUSS_THEME, 'theme snapshots run per theme: set TRUSS_THEME (classic is pinned by theme-pixels.spec.ts)');
	test.skip(!ENABLED, 'theme snapshots compare against CI (Ubuntu) pixels: they run on CI, or locally with TRUSS_SNAPSHOTS=1');
	const updating = () => test.info().config.updateSnapshots === 'all' || test.info().config.updateSnapshots === 'changed';
	const hasAny = existsSync(DIR) && readdirSync(DIR).some((f) => f.endsWith('.png'));

	for (const scheme of ['light', 'dark'] as const) {
		for (const name of SNAPSHOT_COMPONENTS) {
			test(`${name} (${scheme})`, async ({ h }) => {
				const file = `${name}-${scheme}.png`;
				if (!updating()) {
					test.skip(!hasAny, `no baselines for the ${TRUSS_THEME} theme yet: ${HOW}`);
					test.skip(!existsSync(new URL(file, DIR)), `no baseline ${TRUSS_THEME}/${file} yet: ${HOW}`);
				}
				await h.theme(scheme);
				const combo = sample(name)[0];
				await h.mount(name, combo);
				// web fonts loaded, finite transitions finished, two frames painted
				await h.page.evaluate(async () => {
					await document.fonts.ready;
					const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
					await Promise.race([Promise.all(finite.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 1500))]);
					await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
				});
				await expect(h.page, `${name} ${labelOf(combo)}`).toHaveScreenshot([TRUSS_THEME!, file], { animations: 'disabled', caret: 'hide', scale: 'css', ...TOLERANCE });
			});
		}
	}
});
