import { test, expect, TRUSS_THEME, type Harness } from './fixtures';
import type { Locator } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { labelOf, type Combo } from '../src/harness/combos';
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

type Shot = {
	/** The harness entry to mount (default: the snapshot's own name). */
	mount?: string;
	/** The combination to mount (default: the entry's first all-pairs combination). Deterministic: no clocks, no today's date, no media. */
	combo?: Combo;
	/** Props on top of the combination's (plain data only). */
	props?: Record<string, unknown>;
	/**
	 * Bring an interactive surface to the state worth comparing (a popover open, an item highlighted, a tooltip shown) and return what
	 * the screenshot is clipped to (plus `MARGIN` for the shadow); without it the whole viewport is captured.
	 */
	open?: (h: Harness) => Promise<Locator[]>;
};

/** Pointer hover on an item: a theme's highlight fill and edge, without the keyboard focus ring (no :focus-visible after a click). */
const hover = async (l: Locator) => { await l.hover(); };

/**
 * One per family of theme hooks (#294: each in a state that shows its theme styling, not a closed trigger or a bare list). Components
 * without an entry in `combo` keep their first all-pairs combination, so their baselines carry over.
 */
export const SNAPSHOTS: Record<string, Shot> = {
	Button: { combo: { variant: 'filled', intent: 'primary', size: 'md', icon: true, rightIcon: false, loading: false, disabled: false, href: false, label: true, pressed: false, count: 'none', anchor: 'none' } },
	Badge: {},
	Input: { combo: { label: true, hint: true, error: false, icon: true, right: false, size: 'md', disabled: false, placeholder: false, value: 'abc' } },
	// open, the selected option marked and another one hovered
	Select: {
		combo: { label: true, searchable: false, disabled: false, error: false, size: 'md', value: 'a', placeholder: false, many: false },
		open: async (h) => {
			const field = h.stage.getByRole('combobox');
			await field.click();
			const list = h.page.getByRole('listbox');
			await expect(list).toBeVisible();
			await hover(list.getByRole('option', { name: 'Bravo' }));
			return [h.stage.locator(':scope > *').first(), list.locator('xpath=ancestor::*[@data-tr-popover][1]')];
		}
	},
	Checkbox: { combo: { checked: true, indeterminate: false, disabled: false, hint: false, children: true, label: false, description: false } },
	Switch: { combo: { checked: true, disabled: false, children: true, label: false, description: false } },
	Slider: {},
	SegmentedControl: {},
	Tabs: {},
	Card: { combo: { padding: 'md', elevation: 2, kind: 'static', header: true, footer: true, children: true, media: false, actions: false } },
	Widget: {},
	Dialog: { combo: { size: 'sm', footer: true, alert: false, labels: false } },
	Drawer: { combo: { labels: false, position: 'right', size: 'sm', footer: true } },
	// the menu in its real popover surface (radius, elevation, fill), one item highlighted, a checked, a disabled and a danger item
	Menu: {
		mount: 'MenuButton',
		combo: { variant: 'outlined', intent: 'neutral', size: 'md', iconOnly: false, align: 'start', icon: false, meta: false, descriptions: false },
		props: {
			items: [
				{ heading: 'File' },
				{ label: 'New', icon: 'plus', shortcut: 'mod+n' },
				{ label: 'Open recent', icon: 'folder', description: 'Three files' },
				{ label: 'Auto-save', checked: true },
				{ divider: true },
				{ label: 'Archive', icon: 'archive', disabled: true },
				{ label: 'Delete', icon: 'trash', danger: true }
			]
		},
		open: async (h) => {
			const trigger = h.stage.getByRole('button', { name: 'Actions' });
			await trigger.click();
			const menu = h.page.getByRole('menu', { name: 'Actions' });
			await expect(menu).toBeVisible();
			await hover(menu.getByRole('menuitem', { name: 'Open recent' }));
			return [trigger, menu.locator('xpath=ancestor::*[@data-tr-popover][1]')];
		}
	},
	Tooltip: {
		combo: { placement: 'bottom', delay: 0, shortcut: true, rich: false },
		open: async (h) => {
			const target = h.stage.getByTestId('tip-target');
			await target.hover();
			const tip = h.page.getByRole('tooltip');
			await expect(tip).toHaveAttribute('data-ready', 'true');
			return [target, tip];
		}
	},
	Toaster: {},
	DataTable: {},
	Navbar: { combo: { brand: true, start: false, center: false, end: true, sticky: false, variant: 'solid', elevated: true, menu: true, menuAlign: 'center', menuPosition: 'right', menuFooter: false, contained: true } },
	PageHeader: {},
	Breadcrumbs: { combo: { count: 3, max: 3, hrefs: true, handlers: false, current: true, trailing: false, labels: false } },
	Alert: {},
	ProgressBar: {},
	StatTile: {},
	BarChart: {},
	// pinned to the combination the baselines were taken from: #374's options (x reference lines, axis titles, a cursor) moved the first all-pairs one
	LineChart: { combo: { area: false, stacked: true, zeroBaseline: false, directLabels: false, series: 3, nulls: false, dates: false, title: false, subtitle: false, labels: true, xRefs: false, axisTitles: false, cursor: 'none' } },
	Tree: {}
};
export const SNAPSHOT_COMPONENTS = Object.keys(SNAPSHOTS);

/** Room around a clipped surface for its shadow (the deepest theme elevation fades out well within it). */
const MARGIN = 40;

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

/** The union of the boxes, grown by `MARGIN` and kept inside the viewport (whole pixels, so the clip is the same on every run). */
async function clipOf(h: Harness, parts: Locator[]) {
	const boxes = (await Promise.all(parts.map((l) => l.boundingBox()))).filter((b) => !!b);
	expect(boxes.length, 'the surface to clip to is on screen').toBeGreaterThan(0);
	const vp = h.page.viewportSize()!;
	const x0 = Math.max(0, Math.floor(Math.min(...boxes.map((b) => b.x)) - MARGIN));
	const y0 = Math.max(0, Math.floor(Math.min(...boxes.map((b) => b.y)) - MARGIN));
	const x1 = Math.min(vp.width, Math.ceil(Math.max(...boxes.map((b) => b.x + b.width)) + MARGIN));
	const y1 = Math.min(vp.height, Math.ceil(Math.max(...boxes.map((b) => b.y + b.height)) + MARGIN));
	return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** Web fonts loaded, finite transitions and animations finished, two frames painted. */
const settled = (h: Harness) =>
	h.page.evaluate(async () => {
		await document.fonts.ready;
		const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
		await Promise.race([Promise.all(finite.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 1500))]);
		await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
	});

test.describe(`theme snapshots (${TRUSS_THEME ?? 'no TRUSS_THEME'})`, () => {
	test.skip(!TRUSS_THEME, 'theme snapshots run per theme: set TRUSS_THEME (classic is pinned by theme-pixels.spec.ts)');
	test.skip(!ENABLED, 'theme snapshots compare against CI (Ubuntu) pixels: they run on CI, or locally with TRUSS_SNAPSHOTS=1');
	const updating = () => test.info().config.updateSnapshots === 'all' || test.info().config.updateSnapshots === 'changed';
	const hasAny = existsSync(DIR) && readdirSync(DIR).some((f) => f.endsWith('.png'));

	for (const scheme of ['light', 'dark'] as const) {
		for (const [name, shot] of Object.entries(SNAPSHOTS)) {
			test(`${name} (${scheme})`, async ({ h }) => {
				const file = `${name}-${scheme}.png`;
				if (!updating()) {
					test.skip(!hasAny, `no baselines for the ${TRUSS_THEME} theme yet: ${HOW}`);
					test.skip(!existsSync(new URL(file, DIR)), `no baseline ${TRUSS_THEME}/${file} yet: ${HOW}`);
				}
				await h.theme(scheme);
				const entry = shot.mount ?? name;
				const combo = shot.combo ?? sample(entry)[0];
				await h.mount(entry, combo, shot.props ? { props: shot.props } : {});
				await settled(h);
				// an overlay autofocuses its close button, whose focus tooltip (opened on a timer) and focus ring would race the capture
				// and cover the button: drop that focus, so the captured state is the surface at rest
				await h.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
				await expect(h.page.getByRole('tooltip')).toHaveCount(0);
				const parts = shot.open ? await shot.open(h) : null;
				await settled(h);
				const clip = parts ? await clipOf(h, parts) : undefined;
				await expect(h.page, `${name} ${labelOf(combo)}`).toHaveScreenshot([TRUSS_THEME!, file], { animations: 'disabled', caret: 'hide', scale: 'css', clip, ...TOLERANCE });
			});
		}
	}
});
