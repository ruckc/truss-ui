#!/usr/bin/env node
/**
 * Theme hooks (#288): the optional `--tr-*` custom properties that themes set and components read.
 *
 * A hook is left UNDEFINED by the library. Every component that honours one reads it with today's value as the fallback,
 * `var(--tr-radius-button, var(--tr-radius-sm))`, so with no theme nothing renders differently, and a subtree that re-themes a
 * base token (`--tr-radius-sm`, `--tr-primary`) still restyles the component, exactly as before. (A hook defined on :root would be
 * resolved there and freeze the base token it points at.)
 *
 * This file is the registry: name, group, default (the fallback every reader uses) and what it does. Run it to
 *   - scan src/lib and packages/<pkg>/src/lib for every `var(--tr-<hook>, …)` read and record which components read it,
 *   - write src/docs/theme-hooks.json for the Themes docs page,
 *   - write src/lib/styles/theme-reset.css (#290): on every theme element, each hook back to undefined and each base token a theme
 *     may set back to its classic value, so a theme nested in another theme starts from classic instead of inheriting the outer one,
 * and with --check fail (exit 1) when a registered hook is read nowhere, a reader uses a different fallback than the registry
 * says, or either output is stale. tests-ssr/themes.test.mjs runs the check.
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** @type {{ name: string; group: string; default: string; about: string }[]} */
export const HOOKS = [
	// ── Shape: per-role corner radii (a theme changes the role, not the scale; the scale --tr-radius-sm/md/lg/pill still applies everywhere else)
	{ name: '--tr-radius-button', group: 'Shape', default: 'var(--tr-radius-sm)', about: 'Buttons (every variant but FAB), split and menu buttons, the ends of a ButtonGroup. A pill theme sets var(--tr-radius-pill).' },
	{ name: '--tr-radius-field', group: 'Shape', default: 'var(--tr-radius-sm)', about: 'Text fields and pickers: Input, Select trigger, PinInput cells and every `.tr-control` field (Textarea, Combobox, MultiSelect, TagInput, date and time pickers, ColorPicker…).' },
	{ name: '--tr-radius-control', group: 'Shape', default: 'var(--tr-radius-md)', about: 'The SegmentedControl track (its options use --tr-radius-control-item).' },
	{ name: '--tr-radius-control-item', group: 'Shape', default: 'var(--tr-radius-sm)', about: 'A SegmentedControl option (the raised pill inside the track).' },
	{ name: '--tr-radius-checkbox', group: 'Shape', default: 'var(--tr-radius-sm)', about: 'The Checkbox box.' },
	{ name: '--tr-radius-switch', group: 'Shape', default: 'var(--tr-radius-pill)', about: 'The Switch track. Its thumb uses --tr-radius-switch-thumb.' },
	{ name: '--tr-radius-switch-thumb', group: 'Shape', default: '50%', about: 'The Switch thumb (a square-switch theme sets 1px or 2px).' },
	{ name: '--tr-radius-badge', group: 'Shape', default: 'var(--tr-radius-pill)', about: 'Badge. A square-badge theme sets var(--tr-radius-sm).' },
	{ name: '--tr-radius-chip', group: 'Shape', default: 'var(--tr-radius-sm)', about: 'Tag.' },
	{ name: '--tr-radius-toggle', group: 'Shape', default: 'var(--tr-radius-pill)', about: 'ToggleChip and the chips of ChipGroup.' },
	{ name: '--tr-radius-avatar', group: 'Shape', default: '50%', about: 'Avatar (and its image), the AvatarGroup overflow count.' },
	{ name: '--tr-radius-card', group: 'Shape', default: 'var(--tr-radius-md)', about: 'Card, Panel, Widget and ChartFrame (every chart).' },
	{ name: '--tr-radius-dialog', group: 'Shape', default: 'var(--tr-radius-lg)', about: 'Dialog (and FormDialog, confirm and prompt dialogs), the inner edge of a Drawer.' },
	{ name: '--tr-radius-menu', group: 'Shape', default: 'var(--tr-radius-md)', about: 'Floating surfaces: Popover (Menu, Select, Combobox, HoverCard and other popups), ContextMenu, submenus.' },
	{ name: '--tr-radius-tooltip', group: 'Shape', default: 'var(--tr-radius-sm)', about: 'Tooltip bubbles (TooltipTip).' },
	{ name: '--tr-radius-toast', group: 'Shape', default: 'var(--tr-radius-pill)', about: 'Toasts.' },
	{ name: '--tr-radius-item', group: 'Shape', default: 'var(--tr-radius-sm)', about: 'Rows inside a list surface: Menu items, Select / OptionList options, CommandPalette results, Tree rows.' },
	{ name: '--tr-radius-nav', group: 'Shape', default: 'var(--tr-radius-pill)', about: 'Sidebar items. (NavLink uses --tr-radius-nav-link.)' },
	{ name: '--tr-radius-nav-link', group: 'Shape', default: 'var(--tr-radius-md)', about: 'NavLink (the navbar link style).' },
	{ name: '--tr-radius-tab', group: 'Shape', default: 'var(--tr-radius-sm) var(--tr-radius-sm) 0 0', about: 'A line-variant Tab (the top corners). A segmented-pill theme sets var(--tr-radius-pill).' },
	{ name: '--tr-radius-kbd', group: 'Shape', default: 'var(--tr-radius-sm)', about: 'Kbd keys.' },
	{ name: '--tr-radius-progress', group: 'Shape', default: '3px', about: 'ProgressBar track and fill.' },
	{ name: '--tr-slider-rail-radius', group: 'Shape', default: '2px', about: 'Corners of the Slider rail and its fill.' },
	{ name: '--tr-slider-thumb-radius', group: 'Shape', default: '50%', about: 'The Slider thumb (a square-control theme sets 1px or 2px).' },

	// ── Surfaces and elevation (the four --tr-elevation-N recipes are ordinary tokens: a theme sets them directly)
	{ name: '--tr-canvas', group: 'Surfaces', default: 'var(--tr-surface)', about: 'The page background behind everything (body and .tr-root). A theme with raised cards on a tinted canvas sets it below --tr-surface.' },
	{ name: '--tr-card-bg', group: 'Surfaces', default: 'var(--tr-surface-container-low)', about: 'Card, Panel, Widget and ChartFrame fill.' },
	{ name: '--tr-card-border-color', group: 'Surfaces', default: 'var(--tr-outline-variant)', about: 'The 1px border of Card, Panel, Widget and ChartFrame. A borderless theme sets transparent and draws the edge in the shadow.' },
	{ name: '--tr-card-shadow', group: 'Surfaces', default: 'none', about: 'The shadow of a Card with no elevation set, and of ChartFrame (Panel keeps var(--tr-elevation-1)). A theme where every card is raised sets e.g. var(--tr-elevation-1).' },
	{ name: '--tr-overlay-bg', group: 'Surfaces', default: 'var(--tr-surface-container-low)', about: 'Fill of floating surfaces: Popover (and everything built on it), ContextMenu, submenus, Dialog, Drawer.' },
	{ name: '--tr-card-header-bg', group: 'Surfaces', default: 'var(--tr-surface-container)', about: 'Fill of the Card and Panel header. A ruled theme sets var(--tr-card-bg) so the header is part of the plate.' },
	{ name: '--tr-dialog-header-bg', group: 'Surfaces', default: 'var(--tr-surface-container)', about: 'Fill of the Dialog and Drawer header.' },
	{ name: '--tr-toast-bg', group: 'Surfaces', default: 'var(--tr-surface-container-highest)', about: 'Fill of a toast (Toaster). Keep var(--tr-on-surface) at 4.5:1 on it.' },
	{ name: '--tr-toast-border-color', group: 'Surfaces', default: 'var(--tr-outline-variant)', about: 'The 1px border of a toast; transparent when the elevation draws the edge.' },
	{ name: '--tr-toast-color-scheme', group: 'Surfaces', default: 'inherit', about: 'The colour scheme a toast is drawn in. var(--tr-color-scheme-inverse) draws it inverse: every light-dark() colour inside it (fill, text, glyph, buttons, focus ring) resolves to the other scheme. Only colours written with light-dark() follow it (a theme\'s; classic\'s hex palette and --tr-shadow-color do not), so set it only in a theme that writes every colour role that way. Ignored under forced colours.' },
	{ name: '--tr-field-bg', group: 'Surfaces', default: 'var(--tr-surface-container-low)', about: 'Resting fill of fields (Input, Select, .tr-control fields).' },
	{ name: '--tr-field-bg-hover', group: 'Surfaces', default: 'var(--tr-surface-container)', about: 'Hovered and focused field fill.' },
	{ name: '--tr-field-border-color', group: 'Surfaces', default: 'var(--tr-outline-variant)', about: 'Resting field border colour.' },
	{ name: '--tr-field-border-color-hover', group: 'Surfaces', default: 'var(--tr-outline)', about: 'Hovered field border colour.' },
	{ name: '--tr-field-shadow', group: 'Surfaces', default: 'none', about: 'Resting field shadow: a sunken well is e.g. `inset 0 1px 2px <tint>, inset 0 0 0 1px <hairline>`.' },
	{ name: '--tr-field-shadow-focus', group: 'Surfaces', default: 'inset 0 -2px 0 var(--tr-primary), var(--tr-focus-ring)', about: 'Focused field shadow (box-shadow list). The default is the 2px primary bottom bar plus the focus ring. An invalid field uses --tr-field-shadow-focus-invalid.' },
	{ name: '--tr-field-shadow-focus-invalid', group: 'Surfaces', default: 'inset 0 -2px 0 var(--tr-danger), 0 0 0 2px var(--tr-surface), 0 0 0 4px var(--tr-danger)', about: 'Focused invalid field shadow (Input uses its own softer danger ring: --tr-input-shadow-focus-invalid).' },
	{ name: '--tr-input-shadow-focus-invalid', group: 'Surfaces', default: 'inset 0 -2px 0 var(--tr-danger), 0 0 0 3px color-mix(in srgb, var(--tr-danger) 30%, transparent)', about: 'Focused invalid Input shadow.' },
	{ name: '--tr-field-border-color-focus', group: 'Surfaces', default: 'var(--tr-primary)', about: 'Border colour of a focused field (Input, Select, PinInput, every `.tr-control` field: Textarea, NumberInput, the pickers…), e.g. the focus signal. An invalid field keeps its danger border.' },
	{ name: '--tr-field-shadow-invalid', group: 'Surfaces', default: 'var(--tr-field-shadow, none)', about: 'Shadow of an invalid field at rest (before focus), e.g. a 3px danger edge `inset 3px 0 0 var(--tr-danger)`. Focused, it uses --tr-field-shadow-focus-invalid (--tr-input-shadow-focus-invalid for Input).' },
	{ name: '--tr-track-shadow', group: 'Surfaces', default: 'none', about: 'Sunken tracks and wells: the SegmentedControl track, the Switch track and the ProgressBar track.' },
	{ name: '--tr-chrome-bg', group: 'Surfaces', default: 'var(--tr-surface-container-low)', about: 'App chrome fill: Navbar and Sidebar. For glass, set a translucent colour and --tr-chrome-backdrop; under prefers-reduced-transparency the components switch to --tr-chrome-bg-opaque.' },
	{ name: '--tr-chrome-bg-opaque', group: 'Surfaces', default: 'var(--tr-surface-container-low)', about: 'The opaque fill Navbar and Sidebar use under prefers-reduced-transparency: reduce (and where backdrop-filter is unsupported).' },
	{ name: '--tr-chrome-backdrop', group: 'Surfaces', default: 'none', about: 'backdrop-filter of Navbar and Sidebar, e.g. `blur(18px) saturate(1.4)`. Dropped under reduced transparency.' },
	{ name: '--tr-chrome-border-color', group: 'Surfaces', default: 'var(--tr-outline-variant)', about: 'The rule under the Navbar and beside the Sidebar.' },
	{ name: '--tr-chrome-inset', group: 'Surfaces', default: '0px', about: 'Floating chrome: the margin around the Navbar (top and sides) and the Sidebar (every side), so they float as panels over --tr-canvas. A sticky Navbar sticks this far from the top.' },
	{ name: '--tr-chrome-radius', group: 'Surfaces', default: '0', about: 'Corners of the Navbar and the Sidebar (pair it with --tr-chrome-inset for floating panels).' },
	{ name: '--tr-chrome-shadow', group: 'Surfaces', default: 'var(--tr-elevation-1) (Navbar), none (Sidebar)', about: 'Shadow of the Navbar (an elevated one; `elevated={false}` still removes it) and of the Sidebar, e.g. var(--tr-elevation-2) for a floating panel.' },
	{ name: '--tr-fp-bare-shadow', group: 'Surfaces', default: 'drop-shadow(0 1px 2px rgb(var(--tr-shadow-color) / 0.3)) drop-shadow(0 2px 6px rgb(var(--tr-shadow-color) / 0.15))', about: 'The `filter` of a FloatingPanel with `surface="bare"`: a drop shadow that follows the shape its content paints (an Avatar floating over a map). Keep it to soft, offset drop-shadow() layers: no zero-blur ring, as there is no surface for it to outline. Dropped in forced colors.' },

	// ── Type
	{ name: '--tr-display-weight', group: 'Type', default: '700 (600 for the Dialog title)', about: 'Weight of display text: Heading, PageHeader and Hero titles, Stat and StatTile values, the Dialog title.' },
	{ name: '--tr-display-axes', group: 'Type', default: 'normal', about: "font-variation-settings for display text, e.g. `'wdth' 112` or `'SOFT' 100, 'opsz' 96`." },
	{ name: '--tr-text-title', group: 'Type', default: 'var(--tr-text-xl)', about: 'PageHeader title size.' },
	{ name: '--tr-text-stat', group: 'Type', default: 'var(--tr-text-2xl)', about: 'Stat value size (size md; lg uses --tr-text-stat-lg).' },
	{ name: '--tr-text-stat-lg', group: 'Type', default: 'var(--tr-text-3xl)', about: 'Stat value size at size lg.' },
	{ name: '--tr-label-font', group: 'Type', default: 'per role', about: 'Shared micro-label family. Read (through each role hook) by table headers (DataTable, Table), Breadcrumbs, Badge, Stat labels, and the section headings of Menu and Sidebar. Each role has its own hook that falls back to this one, then to its 1.x value.' },
	{ name: '--tr-label-transform', group: 'Type', default: 'per role', about: 'Shared micro-label text-transform, e.g. uppercase.' },
	{ name: '--tr-label-tracking', group: 'Type', default: 'per role', about: 'Shared micro-label letter-spacing, e.g. 0.09em.' },
	{ name: '--tr-label-size', group: 'Type', default: 'per role', about: 'Shared micro-label font size, e.g. 10.5px.' },
	{ name: '--tr-label-weight', group: 'Type', default: 'per role', about: 'Shared micro-label weight.' },
	{ name: '--tr-table-head-font', group: 'Type', default: 'inherit', about: 'DataTable and Table header cells: family (then --tr-label-font).' },
	{ name: '--tr-table-head-transform', group: 'Type', default: 'inherit', about: 'Table header text-transform (then --tr-label-transform).' },
	{ name: '--tr-table-head-tracking', group: 'Type', default: '0.02em (DataTable), inherit (Table)', about: 'Table header letter-spacing (then --tr-label-tracking).' },
	{ name: '--tr-table-head-size', group: 'Type', default: 'var(--tr-text-sm)', about: 'Table header size (then --tr-label-size).' },
	{ name: '--tr-table-head-weight', group: 'Type', default: '700 (DataTable), 600 (Table)', about: 'Table header weight (then --tr-label-weight).' },
	{ name: '--tr-crumb-font', group: 'Type', default: 'inherit', about: 'Breadcrumbs family (then --tr-label-font). Unset, the trail inherits the page font.' },
	{ name: '--tr-crumb-transform', group: 'Type', default: 'inherit', about: 'Breadcrumbs text-transform (then --tr-label-transform).' },
	{ name: '--tr-crumb-tracking', group: 'Type', default: 'inherit', about: 'Breadcrumbs letter-spacing (then --tr-label-tracking).' },
	{ name: '--tr-crumb-size', group: 'Type', default: 'var(--tr-text-md)', about: 'Breadcrumbs size (then --tr-label-size).' },
	{ name: '--tr-badge-font', group: 'Type', default: 'var(--tr-font-display)', about: 'Badge family (then --tr-label-font).' },
	{ name: '--tr-badge-transform', group: 'Type', default: 'var(--tr-display-transform)', about: 'Badge text-transform (then --tr-label-transform).' },
	{ name: '--tr-badge-tracking', group: 'Type', default: 'var(--tr-display-tracking)', about: 'Badge letter-spacing (then --tr-label-tracking).' },
	{ name: '--tr-badge-size', group: 'Type', default: 'var(--tr-text-sm)', about: 'Badge size (then --tr-label-size).' },
	{ name: '--tr-badge-weight', group: 'Type', default: '600', about: 'Badge weight (then --tr-label-weight).' },
	{ name: '--tr-chip-font', group: 'Type', default: 'var(--tr-font-display)', about: 'Tag and ToggleChip label family. Small UI text: a theme sets it to the UI face (`var(--tr-font-sans)`), not its display face (#295).' },
	{ name: '--tr-chip-tracking', group: 'Type', default: 'var(--tr-display-tracking)', about: 'Tag and ToggleChip letter-spacing; never negative at this size (#295).' },
	{ name: '--tr-chip-transform', group: 'Type', default: 'var(--tr-display-transform)', about: 'Tag and ToggleChip text-transform.' },
	{ name: '--tr-nav-link-font', group: 'Type', default: 'var(--tr-font-display, var(--tr-font-sans))', about: 'NavLink family (#295).' },
	{ name: '--tr-nav-link-tracking', group: 'Type', default: 'var(--tr-display-tracking, normal)', about: 'NavLink letter-spacing; never negative at this size (#295).' },
	{ name: '--tr-nav-link-transform', group: 'Type', default: 'var(--tr-display-transform, none)', about: 'NavLink text-transform.' },
	{ name: '--tr-bottom-nav-font', group: 'Type', default: 'var(--tr-font-display, var(--tr-font-sans))', about: 'BottomNav label family (#295).' },
	{ name: '--tr-list-lead-font', group: 'Type', default: 'var(--tr-font-display, var(--tr-font-sans))', about: 'The ListItem lead-in family (#295).' },
	{ name: '--tr-eyebrow-font', group: 'Type', default: 'var(--tr-font-display, var(--tr-font-sans))', about: 'Eyebrow and Overline family (#295).' },
	{ name: '--tr-stat-label-font', group: 'Type', default: 'inherit', about: 'Stat label family (then --tr-label-font).' },
	{ name: '--tr-stat-label-transform', group: 'Type', default: 'inherit', about: 'Stat label text-transform (then --tr-label-transform).' },
	{ name: '--tr-stat-label-tracking', group: 'Type', default: 'inherit', about: 'Stat label letter-spacing (then --tr-label-tracking).' },
	{ name: '--tr-stat-label-size', group: 'Type', default: 'var(--tr-text-md)', about: 'Stat label size (then --tr-label-size).' },
	{ name: '--tr-heading-label-font', group: 'Type', default: 'inherit', about: 'Section headings inside Menu and Sidebar: family (then --tr-label-font).' },
	{ name: '--tr-heading-label-tracking', group: 'Type', default: '0.06em', about: 'Menu and Sidebar section heading letter-spacing (then --tr-label-tracking).' },
	{ name: '--tr-heading-label-size', group: 'Type', default: 'var(--tr-text-xs)', about: 'Menu and Sidebar section heading size (then --tr-label-size).' },

	// ── States
	{ name: '--tr-focus-color', group: 'States', default: 'var(--tr-primary)', about: 'The band colour of --tr-focus-ring and --tr-focus-ring-inset (composed by tokens.css on :root and on every [data-truss-theme] element). Keep it at 3:1 against every surface. For a glow, override --tr-focus-ring itself (see the authoring guide).' },
	{ name: '--tr-row-hover-bg', group: 'States', default: 'var(--tr-surface-container-low)', about: 'Hovered DataTable row.' },
	{ name: '--tr-row-selected-bg', group: 'States', default: 'color-mix(in srgb, var(--tr-primary-container) 55%, transparent)', about: 'The selected (active) DataTable row.' },
	{ name: '--tr-row-selected-edge', group: 'States', default: 'inset 3px 0 0 var(--tr-primary)', about: 'box-shadow on the first cell of the selected DataTable row (the edge bar). none for a band without a bar.' },
	{ name: '--tr-row-selected-edge-rtl', group: 'States', default: 'inset -3px 0 0 var(--tr-primary)', about: 'The same edge bar mirrored for a right-to-left stacked DataTable row (stackBelow): a theme that changes --tr-row-selected-edge sets this beside it, with the inset x offset negated. none for a band without a bar.' },
	{ name: '--tr-row-checked-bg', group: 'States', default: 'color-mix(in srgb, var(--tr-primary-container) 70%, transparent)', about: 'A checked (multi-selected) DataTable row.' },
	{ name: '--tr-row-radius', group: 'States', default: '0', about: 'Rounds the ends of a hovered, selected or checked DataTable row (the band is painted on the cells, so its first and last cell take the corners). e.g. 12px for a rounded selection band.' },
	{ name: '--tr-row-rule-color', group: 'States', default: 'var(--tr-outline-variant)', about: 'The rule under every DataTable body row; a soft theme sets a hairline.' },
	{ name: '--tr-table-inset', group: 'States', default: '0px', about: 'A length: the DataTable scroller is padded this much at the sides and the bottom inside its frame, e.g. 8px, so a rounded selection band (--tr-row-radius) clears the frame (in a Card or on its own). The top stays flush, so the sticky header still meets the frame; with width="fill" the columns share the width inside the padding (the content box, re-measured when a theme switch changes only the padding), so the inset never adds horizontal overflow.' },
	{ name: '--tr-nav-current-bg', group: 'States', default: 'var(--tr-primary-container)', about: 'The current Sidebar item fill.' },
	{ name: '--tr-nav-current-color', group: 'States', default: 'var(--tr-on-primary-container)', about: 'The current Sidebar item text colour.' },
	{ name: '--tr-nav-current-shadow', group: 'States', default: 'none', about: 'The current Sidebar item shadow: an edge bar (`inset 3px 0 0 <signal>`) or a raise (`var(--tr-elevation-1)`).' },
	{ name: '--tr-nav-current-weight', group: 'States', default: '700', about: 'Weight of the current Sidebar item and the current-page NavLink.' },
	{ name: '--tr-nav-link-current-bg', group: 'States', default: 'color-mix(in srgb, var(--tr-primary) 12%, transparent)', about: 'The current-page NavLink tint.' },
	{ name: '--tr-nav-link-current-shadow', group: 'States', default: 'none', about: 'The current-page NavLink shadow, e.g. an underline `inset 0 -2px 0 <signal>`; keyboard focus still shows the focus ring.' },
	{ name: '--tr-tab-indicator-color', group: 'States', default: 'var(--tr-primary)', about: 'The selected line-Tab underline (and the document tab top bar). transparent hides it.' },
	{ name: '--tr-tab-indicator-height', group: 'States', default: '3px', about: 'The selected line-Tab underline thickness.' },
	{ name: '--tr-tab-selected-color', group: 'States', default: 'var(--tr-primary-text, var(--tr-primary))', about: 'Selected line-Tab label colour (not the document variant: see --tr-tab-document-selected-color).' },
	{ name: '--tr-tab-document-selected-color', group: 'States', default: 'var(--tr-primary-text, var(--tr-primary))', about: 'Selected document-Tab label colour. The selected document tab sits on the sheet (--tr-surface), so keep it at 4.5:1 there; the line/pill --tr-tab-selected-color, -bg and -shadow do not reach it.' },
	{ name: '--tr-tab-selected-bg', group: 'States', default: 'none', about: 'Selected line-Tab fill (a segmented-pill theme sets a raised surface).' },
	{ name: '--tr-tab-selected-shadow', group: 'States', default: 'none', about: 'Selected line-Tab shadow (e.g. var(--tr-elevation-1)); keyboard focus still shows the focus ring.' },
	{ name: '--tr-tabs-rule-color', group: 'States', default: 'var(--tr-outline-variant)', about: 'The rule under a line tab list. transparent removes it.' },
	{ name: '--tr-tabs-track-bg', group: 'States', default: 'none', about: 'Fill behind a line tab list (a segmented track).' },
	{ name: '--tr-tabs-track-shadow', group: 'States', default: 'inset 0 -1px 0 var(--tr-tabs-rule-color, var(--tr-outline-variant))', about: 'The whole box-shadow of a line tab list. The default draws the rule; a segmented-pill theme sets a sunken well (and usually --tr-tabs-track-bg, -radius and -padding).' },
	{ name: '--tr-tabs-track-radius', group: 'States', default: '0', about: 'Corners of the tab list track.' },
	{ name: '--tr-tabs-track-padding', group: 'States', default: '0 0 1px', about: 'Padding of the tab list track (the 1px keeps the underline on the rule).' },
	{ name: '--tr-tabs-track-width', group: 'States', default: 'auto', about: 'Width of the tab list track (never wider than its container; it scrolls when the tabs do not fit). A segmented-pill theme sets max-content so the track hugs its tabs instead of spanning the row.' },
	{ name: '--tr-tab-hover-bg', group: 'States', default: 'var(--tr-surface-container-high)', about: 'Hovered line or pill Tab fill (also over the selected tab).' },
	{ name: '--tr-segment-selected-bg', group: 'States', default: 'var(--tr-surface)', about: 'The raised pill behind the checked SegmentedControl option.' },
	{ name: '--tr-segment-selected-shadow', group: 'States', default: 'var(--tr-elevation-1)', about: 'Shadow of the checked SegmentedControl pill; keyboard focus shows the focus ring instead.' },
	{ name: '--tr-segment-selected-color', group: 'States', default: 'var(--tr-primary-text, var(--tr-primary))', about: 'Label colour of the checked SegmentedControl option. An inverted pill (--tr-segment-selected-bg: var(--tr-on-surface)) sets var(--tr-surface).' },
	{ name: '--tr-item-hover-bg', group: 'States', default: 'var(--tr-surface-container-highest)', about: 'The highlighted Menu item and the active Select / OptionList option.' },
	{ name: '--tr-button-filled-shadow', group: 'States', default: 'var(--tr-elevation-1)', about: 'Resting shadow of a filled Button (a glow theme sets a coloured lift).' },
	{ name: '--tr-button-filled-image', group: 'States', default: 'none', about: 'background-image over a filled Button’s fill, e.g. a sheen `linear-gradient(180deg, oklch(1 0 0 / .12), oklch(0 0 0 / .08))`. Per-intent tints can be declared on `.tr-btn` itself (see the guide).' },
	{ name: '--tr-button-sheen', group: 'States', default: 'transparent', about: 'A filled Button blends from its fill into this colour toward its end (a 120deg gradient from 30%), e.g. `.tr-btn[data-intent=\'primary\'] { --tr-button-sheen: <brand sheen> }` per intent, or in the theme scope for every intent. No --c needed.' },
	{ name: '--tr-button-tonal-shadow', group: 'States', default: 'none', about: 'Resting shadow of a tonal Button: depth, e.g. a bevel `inset 0 1px 0 <highlight>` and a lift `0 1px 2px <shade>`.' },
	{ name: '--tr-button-outlined-shadow', group: 'States', default: 'none', about: 'Resting shadow of an outlined Button (its 1px border stays): a bevel and a lift, as --tr-button-tonal-shadow.' },
	{ name: '--tr-button-sweep', group: 'States', default: 'none', about: 'A highlight that sweeps once across a filled Button on hover: a background image three times the button width, e.g. `linear-gradient(105deg, transparent 35%, oklch(1 0 0 / .28) 50%, transparent 65%)`. Timed by --tr-button-sweep-dur; no travel under reduced motion.' },
	{ name: '--tr-badge-dot-shadow', group: 'States', default: 'none', about: "box-shadow of a Badge's status dot, e.g. a glow `0 0 8px var(--c)` declared on `.tr-badge` (where `--c`, the intent colour, exists)." },
	{ name: '--tr-badge-dot-animation', group: 'States', default: 'none', about: "animation of a Badge's status dot, e.g. a pulse on `.tr-badge[data-status='running']` with the theme's own @keyframes. Always off under prefers-reduced-motion." },
	{ name: '--tr-avatar-image', group: 'States', default: 'none', about: 'background-image over an Avatar’s fill (`--cc` on `.tr-avatar`), e.g. a gradient `linear-gradient(135deg, var(--cc), …)` declared on `.tr-avatar`.' },
	{ name: '--tr-avatar-ring', group: 'States', default: 'none', about: 'box-shadow of an Avatar, e.g. a two-tone ring `0 0 0 2px var(--tr-surface), 0 0 0 4px <brand>`.' },
	{ name: '--tr-press-scale', group: 'States', default: '0.02', about: 'How much a pressed Button shrinks (scale = 1 - this × --tr-motion-distance).' },
	{ name: '--tr-press-transform', group: 'States', default: 'scale(calc(1 - var(--tr-press-scale, 0.02) * var(--tr-motion-distance)))', about: 'The whole transform of a pressed Button. A theme that presses down instead of shrinking sets `translateY(calc(1px * var(--tr-motion-distance)))` (multiply by --tr-motion-distance so reduced motion keeps it still).' },
	{ name: '--tr-item-active-shadow', group: 'States', default: 'none (CommandPalette: inset 2px 0 0 var(--tr-primary))', about: 'box-shadow of the highlighted row in a list surface: the hovered or submenu-open Menu item (keyboard focus keeps the focus ring), the active Select / OptionList option, the active CommandPalette result. An edge bar is `inset 2px 0 0 <signal>`.' },
	{ name: '--tr-item-hover-color', group: 'States', default: 'var(--tr-on-surface) (Menu, CommandPalette), inherit (Select, OptionList)', about: 'Text colour of the highlighted row in a list surface (the --tr-item-hover-bg row): pair it with that fill, e.g. var(--tr-on-primary-container) on var(--tr-primary-container). A danger Menu item uses --tr-item-danger-hover-color.' },
	{ name: '--tr-item-danger-hover-bg', group: 'States', default: 'var(--tr-item-hover-bg, var(--tr-surface-container-highest))', about: 'Fill of a highlighted danger Menu item, e.g. var(--tr-danger-container).' },
	{ name: '--tr-item-danger-hover-color', group: 'States', default: 'var(--tr-danger)', about: 'Text colour of a highlighted danger Menu item, e.g. var(--tr-on-danger-container).' },
	{ name: '--tr-tree-selected-bg', group: 'States', default: 'color-mix(in srgb, var(--tr-primary-container) 60%, transparent)', about: 'The selected Tree row fill (then --tr-row-selected-bg, so one setting styles table and tree selection).' },
	{ name: '--tr-tree-selected-edge', group: 'States', default: 'inset 3px 0 0 var(--tr-primary)', about: 'box-shadow of the selected Tree row, its edge bar (then --tr-row-selected-edge). none for a band without a bar.' },
	{ name: '--tr-slider-rail-bg', group: 'States', default: 'var(--tr-surface-container-highest)', about: 'The Slider rail (the unfilled track).' },
	{ name: '--tr-slider-rail-shadow', group: 'States', default: 'inset 0 0 0 1px var(--tr-outline-variant)', about: 'box-shadow of the Slider rail: the default draws a 1px hairline; a sunken theme sets an inset well, a flat one none.' },
	{ name: '--tr-slider-fill', group: 'States', default: 'var(--tr-primary)', about: 'The filled part of the Slider rail (the thumb keeps --tr-primary).' },
	{ name: '--tr-switch-thumb-bg', group: 'States', default: 'var(--tr-outline)', about: 'The Switch thumb when off (background shorthand: a gradient works, e.g. a lit bead `radial-gradient(circle at 35% 30%, #fff, #eee)`).' },
	{ name: '--tr-switch-thumb-bg-on', group: 'States', default: 'var(--tr-on-primary)', about: 'The Switch thumb when on.' },
	{ name: '--tr-switch-thumb-shadow', group: 'States', default: 'none', about: 'Shadow of the Switch thumb (e.g. a drop shadow so a light thumb reads on a light track).' },

	// ── Layout: the Sidebar rail geometry (#350); the .tr-sidebar-row / .tr-sidebar-icon / .tr-sidebar-rail utilities read them too, for custom Shell sidebar content
	{ name: '--tr-sidebar-icon-inset', group: 'Layout', default: '18px', about: 'Sidebar: the offset of every item\'s icon box from the sidebar\'s inline-start edge, the same collapsed, expanded and in the peek overlay, so icons never move (only labels come and go). The rail is this inset on both sides of the icon box.' },
	{ name: '--tr-sidebar-icon-size', group: 'Layout', default: '20px', about: 'Sidebar: the square box each item\'s icon is centred in (the glyph stays 20px).' },
	{ name: '--tr-sidebar-item-h', group: 'Layout', default: 'calc(var(--tr-control-h) + 4px)', about: 'Sidebar: the height of an item row and of the collapse button, the same in every state.' },
	{ name: '--tr-sidebar-rail-width', group: 'Layout', default: 'calc(2 * var(--tr-sidebar-icon-inset, 18px) + var(--tr-sidebar-icon-size, 20px))', about: 'Sidebar: the width of the collapsed rail (56px by default). Keep it at least the icon inset plus the icon box plus 8px, or the rail clips its items.' },

	// ── Motion
	{ name: '--tr-ease-spring', group: 'Motion', default: 'var(--tr-ease)', about: 'Easing of travel that may overshoot: the Switch thumb, the RadioGroup dot and the Button press. A linear() spring goes here. Reduced motion already collapses travel (--tr-dur-move), so a spring needs no media query.' },
	{ name: '--tr-dur-travel', group: 'Motion', default: 'var(--tr-dur)', about: 'A theme’s travel duration. tokens.css derives --tr-dur-move from it (and collapses it under reduced motion), so set this, never --tr-dur-move, in a theme.' },
	{ name: '--tr-dur-travel-fast', group: 'Motion', default: 'var(--tr-dur-fast)', about: 'A theme’s short travel duration; --tr-dur-move-fast derives from it.' },
	{ name: '--tr-indicator-slide', group: 'Motion', default: '0', about: '1 makes the selected line-Tab pill (--tr-tab-selected-bg / -shadow) and the checked SegmentedControl pill slide to the new option on --tr-ease-spring over --tr-dur-move; 0 moves them instantly. Reduced motion collapses the slide.' },
	{ name: '--tr-press-dur', group: 'Motion', default: 'var(--tr-dur-move-fast)', about: 'Duration of the Button press (going down). With --tr-release-dur a theme presses quickly and springs back slowly.' },
	{ name: '--tr-press-ease', group: 'Motion', default: 'var(--tr-ease-spring, var(--tr-ease))', about: 'Easing of the Button press (going down), e.g. var(--tr-ease) so only the release overshoots.' },
	{ name: '--tr-release-dur', group: 'Motion', default: 'var(--tr-dur-move-fast)', about: 'Duration of the Button release (springing back), e.g. var(--tr-dur-move).' },
	{ name: '--tr-release-ease', group: 'Motion', default: 'var(--tr-ease-spring, var(--tr-ease))', about: 'Easing of the Button release.' },
	{ name: '--tr-dialog-enter-dur', group: 'Motion', default: 'var(--tr-dur)', about: 'Duration of the Dialog pop-in and the Drawer slide-in (e.g. a soft 520ms spring). Reset it under prefers-reduced-motion if it is long: only the fade remains then.' },
	{ name: '--tr-dialog-enter-ease', group: 'Motion', default: 'var(--tr-ease)', about: 'Easing of the Dialog and Drawer entrance; a linear() soft spring goes here.' },
	{ name: '--tr-dialog-enter-y', group: 'Motion', default: '8px', about: 'How far a Dialog rises as it enters (scaled by --tr-motion-distance, so 0 under reduced motion).' },
	{ name: '--tr-dialog-enter-scale', group: 'Motion', default: '0.02', about: 'How much smaller a Dialog starts (scale = 1 - this × --tr-motion-distance).' },
	{ name: '--tr-popup-enter-dur', group: 'Motion', default: 'var(--tr-dur)', about: 'Duration of the Popover entrance (Menu, Select, Combobox, HoverCard and other popups).' },
	{ name: '--tr-popup-enter-ease', group: 'Motion', default: 'var(--tr-ease)', about: 'Easing of the Popover entrance; a spring makes it pop.' },
	{ name: '--tr-popup-enter-y', group: 'Motion', default: '-4px', about: 'Vertical travel of the Popover entrance (scaled by --tr-motion-distance).' },
	{ name: '--tr-popup-enter-scale', group: 'Motion', default: '0', about: 'How much smaller a Popover starts (scale = 1 - this × --tr-motion-distance), e.g. 0.08 for a pop-in.' },
	{ name: '--tr-toast-enter-dur', group: 'Motion', default: '160ms', about: 'Duration of the toast entrance (a CSS animation; the exit stays a 160ms fade and slide). Under prefers-reduced-motion the entrance is the classic 160ms fade whatever this says.' },
	{ name: '--tr-toast-enter-ease', group: 'Motion', default: 'cubic-bezier(0.33, 1, 0.68, 1)', about: 'Easing of the toast entrance; a linear() spring makes it bounce.' },
	{ name: '--tr-toast-enter-y', group: 'Motion', default: '16px', about: 'How far a toast rises as it enters (scaled by --tr-motion-distance).' },
	{ name: '--tr-toast-enter-scale', group: 'Motion', default: '0', about: 'How much smaller a toast starts (scale = 1 - this × --tr-motion-distance).' },
	{ name: '--tr-button-sweep-dur', group: 'Motion', default: '700ms', about: 'How long the --tr-button-sweep highlight takes to cross a filled Button (× --tr-motion-distance, so 0 under reduced motion).' },
	{ name: '--tr-load-dur', group: 'Motion', default: '0s', about: 'The opt-in load orchestration: when a chart mounts, LineChart lines and Sparklines draw in along their length and LineChart areas rise; a StatTile with a numeric value counts up from 0 (its accessible name and the server render carry the final value from the start). 0s (classic) is off; × --tr-motion-distance, so off under reduced motion.' },
	{ name: '--tr-rise-dur', group: 'Motion', default: '0s', about: 'The opt-in entry rise of repeated content: a StatTile, each Dashboard widget and the PageHeader parts (breadcrumbs, title, subtitle, actions, toolbar) fade in and rise 14px over this duration when they mount, eased by --tr-load-ease, and always end at rest. 0s (classic) is off; × --tr-motion-distance, so off under reduced motion. A StatTile or PageHeader inside a Dashboard widget rises with the widget, not again.' },
	{ name: '--tr-stagger-step', group: 'Motion', default: '0s', about: 'The opt-in stagger: each repeated item starts its entry this long after the one before it. A StatTile counts its place among its siblings (capped at the 8th) and delays its rise and its count-up; Dashboard widgets go in reading order (capped at the 12th); the PageHeader parts in reading order. 0s (classic) is off; × --tr-motion-distance, so off under reduced motion.' },
	{ name: '--tr-load-ease', group: 'Motion', default: 'var(--tr-ease)', about: 'Easing of the load orchestration, e.g. an ease-out `cubic-bezier(0.16, 1, 0.3, 1)`.' },

	// ── Charts
	{ name: '--tr-chart-grid-color', group: 'Charts', default: 'var(--tr-outline-variant)', about: 'Gridlines of BarChart, LineChart, ScatterChart, Histogram.' },
	{ name: '--tr-chart-grid-opacity', group: 'Charts', default: '0.6', about: 'Gridline opacity.' },
	{ name: '--tr-chart-grid-dash', group: 'Charts', default: 'none', about: 'Gridline stroke-dasharray, e.g. `2 4`.' },
	{ name: '--tr-chart-tick-color', group: 'Charts', default: 'var(--tr-on-surface-variant)', about: 'Axis tick labels.' },
	{ name: '--tr-chart-key-radius', group: 'Charts', default: '2px', about: 'Legend swatches in ChartFrame.' },
	{ name: '--tr-chart-tick-font', group: 'Charts', default: 'inherit', about: "Axis tick label family, e.g. var(--tr-font-mono). DensityChart's canvas reads it too (falling back to --tr-font-sans)." },
	{ name: '--tr-chart-axis-color', group: 'Charts', default: 'none', about: 'The axis lines along the left and bottom edge of the plot in BarChart, LineChart, Histogram and ScatterChart (and DensityChart\'s canvas). Classic draws none (the gridlines carry the scale); e.g. var(--tr-on-surface) for ink axes.' },
	{ name: '--tr-chart-axis-width', group: 'Charts', default: '1', about: 'Stroke width of the axis lines (a number, in px), when --tr-chart-axis-color draws them.' },
	{ name: '--tr-chart-bar-radius', group: 'Charts', default: '4', about: 'Corner radius (px) of the data end of BarChart and Histogram bars; 0 for square bars. Read from script at the plot (and again on a theme change), so it takes a number, not a var().' },
	{ name: '--tr-chart-legend-radius', group: 'Charts', default: 'var(--tr-radius-sm)', about: 'Corners of the ChartFrame legend buttons (the series toggles); var(--tr-radius-pill) for pills.' },
	{ name: '--tr-chart-legend-bg', group: 'Charts', default: 'none', about: 'Fill of the ChartFrame legend buttons.' },
	{ name: '--tr-chart-legend-bg-hover', group: 'Charts', default: 'var(--tr-chart-legend-bg, none)', about: 'Fill of a hovered ChartFrame legend button.' },
	{ name: '--tr-chart-legend-color', group: 'Charts', default: 'var(--tr-on-surface-variant)', about: 'Text colour of the ChartFrame legend buttons. Keep it at 4.5:1 on --tr-chart-legend-bg.' },
	{ name: '--tr-chart-legend-weight', group: 'Charts', default: 'normal', about: 'Font weight of the ChartFrame legend buttons.' },
	{ name: '--tr-chart-legend-height', group: 'Charts', default: 'auto', about: 'Height of the ChartFrame legend buttons, e.g. 32px for pills.' },
	{ name: '--tr-chart-legend-padding', group: 'Charts', default: '2px 4px', about: 'Padding of the ChartFrame legend buttons.' },
	{ name: '--tr-chart-legend-gap', group: 'Charts', default: '4px 12px', about: 'Gap between the ChartFrame legend buttons (row, column).' },
	{ name: '--tr-chart-key-width', group: 'Charts', default: '10px', about: 'Width of a ChartFrame legend swatch (a line swatch is wider than tall, e.g. 14px by 6px).' },
	{ name: '--tr-chart-key-height', group: 'Charts', default: '10px', about: 'Height of a ChartFrame legend swatch.' },
	{ name: '--tr-chart-line-width', group: 'Charts', default: '2', about: 'Stroke width of LineChart series lines.' },
	{ name: '--tr-chart-line-glow', group: 'Charts', default: 'none', about: 'filter on LineChart series lines; currentColor is the series colour there, e.g. `drop-shadow(0 4px 8px color-mix(in oklab, currentColor 45%, transparent))`.' },
	{ name: '--tr-chart-area-opacity', group: 'Charts', default: '0.14', about: 'Fill opacity of an unstacked LineChart area (a stacked area keeps 0.55).' },
	{ name: '--tr-chart-area-fade', group: 'Charts', default: 'none', about: 'mask-image of an unstacked LineChart area, e.g. `linear-gradient(#000 10%, transparent)` to fade it toward the baseline.' },
	{ name: '--tr-stat-tile-bg', group: 'Charts', default: 'var(--tr-surface-container-low)', about: 'StatTile fill (corners: --tr-radius-card).' },
	{ name: '--tr-stat-tile-border-color', group: 'Charts', default: 'var(--tr-outline-variant)', about: 'The 1px StatTile border; transparent for a borderless tile.' },
	{ name: '--tr-stat-tile-shadow', group: 'Charts', default: 'none', about: 'StatTile shadow.' },
	{ name: '--tr-stat-featured-bg', group: 'Charts', default: 'var(--tr-primary-container)', about: 'Fill of a `featured` StatTile (the headline number).' },
	{ name: '--tr-stat-featured-image', group: 'Charts', default: 'none', about: 'background-image over the featured StatTile fill, e.g. radial glows.' },
	{ name: '--tr-stat-featured-color', group: 'Charts', default: 'var(--tr-on-primary-container)', about: 'Text, delta and trend-line colour of a featured StatTile. Keep it at 4.5:1 on the fill and the image.' },
	{ name: '--tr-stat-featured-border-color', group: 'Charts', default: 'transparent', about: 'Border colour of a featured StatTile.' },
	{ name: '--tr-stat-featured-shadow', group: 'Charts', default: 'none', about: 'Shadow of a featured StatTile, e.g. a brand glow.' },
	{ name: '--tr-stat-featured-value-size', group: 'Charts', default: 'var(--trc-stat-value-size, 28px)', about: 'Value size of a featured StatTile (size md and auto; sm keeps its own).' }
];

/** Roots scanned for readers. */
const ROOTS = ['src/lib', ...readdirSync(join(root, 'packages')).map((p) => `packages/${p}/src/lib`)].filter((r) => existsSync(join(root, r)));

function* files(dir) {
	for (const f of readdirSync(dir)) {
		const p = join(dir, f);
		if (statSync(p).isDirectory()) yield* files(p);
		else if (/\.(svelte|css|ts)$/.test(f) && !/\.(test|spec)\./.test(f)) yield p;
	}
}

/** Name of the component (or stylesheet) a file is, for the docs table. */
const owner = (p) => {
	const rel = relative(root, p);
	const pkg = rel.match(/^packages\/([^/]+)\//)?.[1];
	const name = basename(p).replace(/\.(svelte|css|ts)$/, '');
	return pkg ? `${name} (${pkg})` : rel.startsWith('src/lib/styles/') ? `${name}.css` : name;
};

export function scan() {
	const names = new Set(HOOKS.map((h) => h.name));
	/** @type {Record<string, Set<string>>} */
	const readers = Object.fromEntries(HOOKS.map((h) => [h.name, new Set()]));
	for (const r of ROOTS)
		for (const f of files(join(root, r))) {
			const src = readFileSync(f, 'utf8');
			for (const m of src.matchAll(/var\((--tr-[a-z0-9-]+)\s*,/g)) if (names.has(m[1])) readers[m[1]].add(owner(f));
			// script reads (canvas drawing, geometry): the hook name as a string literal, e.g. cssVar(st, '--tr-chart-tick-font', …)
			if (!f.endsWith('.css')) for (const m of src.matchAll(/['"`](--tr-[a-z0-9-]+)['"`]/g)) if (names.has(m[1])) readers[m[1]].add(owner(f));
		}
	return HOOKS.map((h) => ({ ...h, readers: [...readers[h.name]].sort() }));
}

const OUT = join(root, 'src/docs/theme-hooks.json');
const RESET_OUT = join(root, 'src/lib/styles/theme-reset.css');

/* ── #290 the theme reset ── */

const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The custom-property declarations of the first rule whose prelude is exactly `prelude` (comments stripped), in source order. */
export function declarations(css, prelude) {
	const src = stripComments(css);
	const at = src.indexOf(`${prelude} {`);
	if (at < 0) throw new Error(`no "${prelude} {" rule`);
	const body = src.slice(src.indexOf('{', at) + 1, src.indexOf('}', at));
	return new Map([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim().replace(/\s+/g, ' ')]));
}

/**
 * Base tokens a theme may set directly (docs/themes-authoring.md, "Base tokens a theme sets directly"), besides every colour role.
 * The reset restores each of them that tokens.css defines on :root. The tokens tokens.css re-derives on every theme element itself
 * (its `[data-truss-theme] { … }` rule: the display font, the elevations, the focus rings, the travel durations) need nothing here.
 */
const SETTABLE = [
	/^--tr-font-(sans|mono)$/,
	/^--tr-display-(tracking|transform)$/,
	/^--tr-text-(xs|sm|md|lg|xl|2xl|3xl|4xl)$/,
	/^--tr-leading-/,
	/^--tr-radius-(sm|md|lg|pill)$/,
	/^--tr-shadow-color$/,
	/^--tr-(ease|dur|dur-fast)$/,
	/^--tr-(control-h|control-h-sm|control-h-lg|row-h|row-h-head|tree-row-h|gap)$/,
	/^--tr-(gutter|navbar-h)$/
];
/** A colour role: its classic value is a colour literal (the palette, the scrim, the syntax and data-type colours). */
const isColour = (v) => /^(#|rgba?\(|hsla?\(|oklch\(|oklab\()/.test(v);
/** The optional text-colour hooks tokens.css documents and leaves undefined (`--tr-primary-text`…). */
const TEXT_HOOKS = ['primary', 'secondary', 'accent', 'success', 'warning', 'danger'].map((r) => `--tr-${r}-text`);
const DENSITIES = ['compact', 'default', 'comfortable'];

/** The custom properties (`--tr-*`, `--trc-*`) the shipped theme stylesheets declare. */
export function themeDeclared() {
	const dir = join(root, 'src/lib/themes');
	const out = new Set();
	for (const f of readdirSync(dir).filter((x) => x.endsWith('.css') && !x.endsWith('-fonts.css')).sort())
		for (const m of stripComments(readFileSync(join(dir, f), 'utf8')).matchAll(/(--trc?-[\w-]+)\s*:/g)) out.add(m[1]);
	return out;
}

/**
 * What the reset does with each property: `initial` (undefined again: every hook, the optional text colours, and whatever a
 * shipped theme sets that classic leaves undefined, such as the chart palettes and a theme's private tokens) or `restore` (the
 * classic value from tokens.css, light and dark). `unrestorable`: tokens.css tokens a theme sets that the reset would not undo.
 */
export function resetPlan() {
	const tokens = readFileSync(join(root, 'src/lib/styles/tokens.css'), 'utf8');
	const light = declarations(tokens, ':root');
	const dark = declarations(tokens, ":root[data-theme='dark']");
	const rederived = declarations(tokens, '[data-truss-theme]');
	const density = Object.fromEntries(DENSITIES.map((d) => [d, declarations(tokens, `[data-density='${d}']`)]));
	const hooks = new Set(HOOKS.map((h) => h.name));
	const restore = [...light].filter(([k, v]) => !rederived.has(k) && (isColour(v) || SETTABLE.some((r) => r.test(k)))).map(([k]) => k);
	const declared = themeDeclared();
	const unrestorable = [...declared].filter((k) => light.has(k) && !hooks.has(k) && !rederived.has(k) && !restore.includes(k));
	const initial = [...new Set([...hooks, ...TEXT_HOOKS, ...[...declared].filter((k) => !hooks.has(k) && !light.has(k)).sort()])];
	return { light, dark, density, restore, initial, unrestorable };
}

/** The text of src/lib/styles/theme-reset.css. */
export function resetCss() {
	const { light, dark, density, restore, initial, unrestorable } = resetPlan();
	if (unrestorable.length) throw new Error(`a theme sets ${unrestorable.join(', ')}, which the theme reset does not restore: add it to SETTABLE in scripts/theme-hooks.mjs`);
	const scaled = restore.filter((k) => density.compact.has(k));
	const darkKeys = restore.filter((k) => dark.has(k));
	const carried = (k) => k.replace(/^--tr-/, '--tr-classic-');
	const decl = (k, v, indent = '\t') => `${indent}${k}: ${v};`;
	return [
		'/*',
		' * GENERATED by scripts/theme-hooks.mjs from its hook registry, tokens.css and the shipped themes: run `node scripts/theme-hooks.mjs`',
		' * after changing any of them. Do not edit by hand (tests-ssr/themes.test.mjs fails when this file is stale).',
		' *',
		' * Theme isolation (#290): every theme element starts from classic instead of inheriting what an outer theme set. Each hook, and',
		' * each property classic leaves undefined that a theme sets, is undefined again (`initial`), so its readers fall back to the classic',
		' * value; each base token a theme may set gets its classic value back, light and dark. The theme on the element then applies its own.',
		' *',
		' * Precedence: every selector is wrapped in :where(), specificity (0,0,0), so this beats inheritance and nothing else: the theme',
		' * rules (0,3,0), the :root and dark-palette rules on <html>, a density on the same element, reduced motion, forced colours and the',
		' * touch targets all win. With no theme, or one theme on <html>, nothing renders differently.',
		' * Density: every [data-density] element also carries the classic density-scaled sizes as --tr-classic-*, so a theme scope gets the',
		' * classic size of its nearest density, set on it, around it or between it and an outer theme.',
		' */',
		':where([data-truss-theme]) {',
		...initial.map((k) => decl(k, 'initial')),
		...restore.map((k) => decl(k, scaled.includes(k) ? `var(${carried(k)}, ${light.get(k)})` : light.get(k))),
		'}',
		'@media (prefers-color-scheme: dark) {',
		"\t:where(:root:not([data-theme='light']) [data-truss-theme]) {",
		...darkKeys.map((k) => decl(k, dark.get(k), '\t\t')),
		'\t}',
		'}',
		":where(:root[data-theme='dark'] [data-truss-theme]) {",
		...darkKeys.map((k) => decl(k, dark.get(k))),
		'}',
		...DENSITIES.flatMap((d) => [`:where([data-density='${d}']) {`, ...scaled.map((k) => decl(carried(k), density[d].get(k))), '}']),
		''
	].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const data = scan();
	const json = JSON.stringify(data, null, '\t') + '\n';
	const reset = resetCss();
	if (process.argv.includes('--check')) {
		const unread = data.filter((h) => h.readers.length === 0).map((h) => h.name);
		const stale = !existsSync(OUT) || readFileSync(OUT, 'utf8') !== json;
		const staleReset = !existsSync(RESET_OUT) || readFileSync(RESET_OUT, 'utf8') !== reset;
		if (unread.length) console.error(`theme hooks registered but read by no component: ${unread.join(', ')}`);
		if (stale) console.error('src/docs/theme-hooks.json is stale: run node scripts/theme-hooks.mjs');
		if (staleReset) console.error('src/lib/styles/theme-reset.css is stale: run node scripts/theme-hooks.mjs');
		process.exit(unread.length || stale || staleReset ? 1 : 0);
	}
	writeFileSync(OUT, json);
	writeFileSync(RESET_OUT, reset);
	console.log(`theme hooks: ${data.length} hooks → src/docs/theme-hooks.json, src/lib/styles/theme-reset.css`);
}
