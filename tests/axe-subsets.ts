/**
 * Named subsets of the harness for the per-theme CI gate (`.github/workflows/ci.yml`, job `themes`). The full matrices run in the
 * weekly sweep (`.github/workflows/theme-sweep.yml`); these keep a push to a few minutes per theme while still exercising every
 * family of theme hooks (shape, surfaces, type, states, motion, charts).
 *
 *   AXE_SUBSET=gate npx playwright test axe-matrix        # the gate's axe run (CI runs it with TRUSS_SCHEME=light and =dark)
 *   AXE_SUBSET=gate-compact TRUSS_DENSITY=compact npx playwright test axe-matrix   # the gate's compact pass (light; classic too)
 *   ONLY=Button,Tabs npx playwright test axe-matrix       # still works, and narrows a subset further
 */

/**
 * The axe gate: one or two components per hook family. Each runs at most `GATE_MAX_COMBOS` of its all-pairs sample, spread evenly
 * over the sample (so the first, middle and last combinations are in).
 */
export const AXE_GATE = [
	// buttons
	'Button', 'SplitButton',
	// fields, selects, pickers
	'Input', 'Select', 'Combobox', 'DatePicker',
	// data
	'DataTable',
	// tabs, segmented
	'Tabs', 'SegmentedControl',
	// menus, popovers, tooltips
	'Menu', 'ConfirmPopover', 'Tooltip',
	// dialogs, drawers, toasts
	'Dialog', 'Drawer', 'Toaster',
	// cards, widgets, dashboards
	'Card', 'Widget', 'Dashboard',
	// navigation chrome
	'Navbar', 'Sidebar', 'Shell', 'PageHeader', 'Breadcrumbs', 'Pagination',
	// small status pieces
	'Badge', 'Avatar', 'ToggleChip', 'Alert', 'ProgressBar',
	// toggles and ranges
	'Switch', 'Checkbox', 'Slider',
	// tree
	'Tree',
	// charts
	'StatTile', 'BarChart', 'LineChart'
] as const;

/** Combinations per component in the gate (the full all-pairs sample runs in the weekly sweep). */
export const GATE_MAX_COMBOS = 3;

/** `n` items of `all`, spread evenly (first and last included); everything when `all` has `n` or fewer. */
export function spread<T>(all: T[], n: number): T[] {
	if (all.length <= n) return all;
	if (n <= 1) return all.slice(0, Math.max(n, 0));
	return Array.from({ length: n }, (_, i) => all[Math.round((i * (all.length - 1)) / (n - 1))]);
}

/**
 * The gate's compact pass (#292): compact density shrinks the controls (20px small buttons, 11px text), so WCAG 2.5.8's 24px
 * target size is what it can break. The gate's components plus those whose icon-button groups or stacked rows sit closest to it
 * (each failed it once: Calendar, TableOfContents, Graph and GraphExplorer's controls, Map's and ZoomControl's; Widget and
 * Dashboard are in the gate already).
 */
export const AXE_GATE_COMPACT = [...AXE_GATE, 'Calendar', 'TableOfContents', 'Graph', 'Map', 'MapControls'] as const;

export const axeSubsets: Record<string, { components: readonly string[]; maxCombos?: number }> = {
	gate: { components: AXE_GATE, maxCombos: GATE_MAX_COMBOS },
	'gate-compact': { components: AXE_GATE_COMPACT, maxCombos: GATE_MAX_COMBOS }
};

/** The subset named by AXE_SUBSET, or null for the whole matrix. Throws on an unknown name, so a typo in CI cannot run nothing. */
export function axeSubset(name = process.env.AXE_SUBSET): { components: readonly string[]; maxCombos?: number } | null {
	if (!name) return null;
	const s = axeSubsets[name];
	if (!s) throw new Error(`AXE_SUBSET=${name} is not one of: ${Object.keys(axeSubsets).join(', ')}`);
	return s;
}

/**
 * The layout-sensitive specs: they measure space (overflow, truncation, title priority, scroll-region detection, column sizing,
 * grid snapping), so a theme's padding, type scale or radius can break them where a colour change cannot. The weekly sweep runs them
 * under every theme (light at default and at compact density). Kept here so CI and the docs read one list.
 */
export const LAYOUT_SPECS = [
	'tabs-overflow-218',
	'toolbar-overflow-218',
	'tabs-truncate-245',
	'button-truncate-244',
	'page-title-priority-219',
	'scroll-focus-tooltip-modal-269-270',
	'datatable-fill-width-226',
	'fixed-column-width-265',
	'datatable-column-resize',
	'grid-layout'
] as const;
