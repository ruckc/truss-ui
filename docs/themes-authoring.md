# Writing a Truss theme (hand-off for #288 phase 2)

Phase 1 shipped the mechanism, the hooks and the test plumbing; `classic` (today's look) is the default and renders pixel-identically. Phase 2 ports one direction each — **Architectural**, **Tactile**, **Expressive** — from the mockups in `~/Projects/ruck/truss-evolution-mockups/directions/` onto the real components using only what is described here. If a treatment cannot be expressed, it is listed under [Gaps](#gaps-component-changes-for-phase-2); do not hack around it in the theme file (no `!important`, no component-internal class names unless listed as public below).

## Files

| What | Where |
| --- | --- |
| The theme | `src/lib/themes/<name>.css` → published as `@ruckc/truss-ui/themes/<name>.css` (the `./themes/*.css` export) |
| Its fonts | `src/lib/themes/<name>-fonts.css` (required, may be just a comment) + the woff2 files and `LICENSE-<Family>.txt` in `src/lib/fonts/` |
| Register it | add the name to `TRUSS_THEMES` in `src/lib/themes.ts` |
| Docs | nothing to do: the switcher and the Themes page (`src/routes/(app)/docs/themes/`) list every `src/lib/themes/*.css` automatically |
| Hook registry | `scripts/theme-hooks.mjs` (run it after adding a hook to a component, or after a theme sets a new token; it regenerates `src/docs/theme-hooks.json` and the theme reset `src/lib/styles/theme-reset.css`) |
| Tests | `TRUSS_THEME=<name>` runs any harness spec under the theme; CI discovers themes from `src/lib/themes/` |

A theme file may contain only rules scoped to its own name (`tests-ssr/themes.test.mjs` lints this): no `!important`, every selector contains `[data-truss-theme='<name>']` (at-rules and `@keyframes` steps excepted), and a rule that styles anything *inside* the theme element (a density element, a component class) sits in `@scope (<scope>) to ([data-truss-theme])` with `:scope<scope> …` selectors, so it stops at a nested theme (see [Nested themes](#nested-themes)).

## The scope template

Copy this. The selector is specificity (0,3,0): above every rule in `tokens.css` (the dark palette is (0,2,0)) whatever the stylesheet order, and below the touch-target rules (id specificity).

```css
/* 1. Everything that does not depend on density */
:is(:root, :root *)[data-truss-theme='tactile'][data-truss-theme] {
	/* colours: ONE declaration per token, light and dark together */
	--tr-primary: light-dark(oklch(0.46 0.088 200), oklch(0.8 0.095 186));
	/* … surfaces, on-*, containers, outline, scrim, syntax, type colours … */
	/* fonts, radii, elevations, hooks … */
	/* density-scaled tokens at the DEFAULT density */
	--tr-control-h-sm: 28px; --tr-control-h: 36px; --tr-control-h-lg: 44px; --tr-row-h: 44px; --tr-row-h-head: 36px;
}

/* 2. compact: a theme element on/inside a compact element, or a compact element inside the theme.
      Anything that reaches INTO the theme element goes in @scope … to ([data-truss-theme]): the rule then stops at a nested theme
      element instead of leaking into it. Write each selector as :scope + the scope selector, (0,4,0) plus the rest: one class above
      the plain template, the same in every browser and bundler (do not use &: browsers count it 0, minifiers rewrite it to :scope). */
@scope (:is(:root, :root *)[data-truss-theme='tactile'][data-truss-theme]) to ([data-truss-theme]) {
	:scope:is(:root, :root *)[data-truss-theme='tactile'][data-truss-theme]:is([data-density='compact'], [data-density='compact'] *),
	:scope:is(:root, :root *)[data-truss-theme='tactile'][data-truss-theme] [data-density='compact'] {
		--tr-control-h-sm: 24px; --tr-control-h: 30px; --tr-control-h-lg: 36px; --tr-row-h: 32px; --tr-row-h-head: 30px;
	}
}

/* 3. an explicit default (and comfortable) subtree inside the theme gets the theme's scale, not classic's */
@scope (:is(:root, :root *)[data-truss-theme='tactile'][data-truss-theme]) to ([data-truss-theme]) {
	:scope:is(:root, :root *)[data-truss-theme='tactile'][data-truss-theme] [data-density='default'] { /* same as block 1's density values */ }
	:scope:is(:root, :root *)[data-truss-theme='tactile'][data-truss-theme] [data-density='comfortable'] { /* comfortable values */ }
}

/* 4. optional media blocks, same scope */
@media (prefers-contrast: more) { :is(:root, :root *)[data-truss-theme='tactile'][data-truss-theme] { --tr-outline-variant: …; } }
```

Only restate the density blocks if the theme changes density-scaled tokens (`--tr-control-h-sm/-h/-h-lg`, `--tr-row-h`, `--tr-row-h-head`, `--tr-tree-row-h`, `--tr-gap`, `--tr-text-xs/sm/md/lg`). The derived chrome heights (`--tr-tab-h`, `--tr-header-h`, `--tr-badge-h`, …) recompute on theme and density elements by themselves.

### Rules that keep composition working

- **Display type is for titles** (#295): `--tr-font-display`, `--tr-display-tracking`, `-transform`, `-weight` and `-axes` are read by title-scale text (headings, Hero, PageHeader and Dialog titles, the Navbar brand, Stat and StatTile values). Small UI text (Tag, ToggleChip, NavLink, BottomNav, ListItem leads, Eyebrow and Overline; Badge through `--tr-badge-*` / `--tr-label-*`) falls back to the display tokens only because classic's display face is the UI face; a theme with its own display face sets `--tr-chip-font/-tracking/-transform`, `--tr-nav-link-font/-tracking/-transform`, `--tr-bottom-nav-font`, `--tr-list-lead-font` and `--tr-eyebrow-font` to `var(--tr-font-sans)` / `normal` / `none`. Negative tracking closes word gaps at small sizes (a wide face's narrow space plus -0.035em made "1 face found" read "1facefound"), so never write a bare negative `--tr-display-tracking`: clamp it so it is 0 below 16px, for any text that still reads it (a small `h4` gets the global heading rule): `--tr-display-tracking: max(-0.035em, min(0px, (16px - 1em) * 100 - 2px));` (`1em` is the reading element's size; the `min()` is 0 below ~15.98px and far below the tracking from 16px up; a positive tracking passes through unchanged). `tests/theme-small-text-295.spec.ts` checks every shipped theme.
- **Dark mode**: use `light-dark(light, dark)` for every colour. `tokens.css` sets `color-scheme` from `data-theme` and the OS preference, so both work on `<html>` and in subtrees. Do not write `[data-theme='dark']` blocks, not even for the tokens a canvas reads (see below).
- **Motion**: set `--tr-dur`, `--tr-dur-fast`, `--tr-ease`, `--tr-ease-spring` and, for travel, `--tr-dur-travel` / `--tr-dur-travel-fast`. Never set `--tr-dur-move`, `--tr-dur-move-fast`, `--tr-motion-distance` or `--tr-spin-factor`: `tokens.css` derives them and reduced motion collapses them on every theme element, after your values.
- **Focus**: set `--tr-focus-color` (the band). `tokens.css` composes `--tr-focus-ring` / `--tr-focus-ring-inset` from it on every theme element, and forced colours swap them for system colours. For a glow, override `--tr-focus-ring` itself with the two classic layers first and the glow appended: `0 0 0 2px var(--tr-surface), 0 0 0 4px var(--tr-focus-color), 0 0 18px 4px color-mix(…)` (the focus spec reads the band and the gap from the first two layers; the forced-colours rule still wins). Keep the band ≥ 3:1 on the gap and every surface.
- **Elevation**: set `--tr-elevation-1..4` directly (any recipe, inset layers allowed: fold a bevel / inner highlight in). Do not rely on `--tr-shadow-color` composition unless you keep the classic recipe.
- **Glass**: `--tr-chrome-bg` (translucent) + `--tr-chrome-backdrop` + `--tr-chrome-bg-opaque`. The components drop the blur and use the opaque fill under `prefers-reduced-transparency` and where `backdrop-filter` is unsupported; nothing to add.
- **Hook values resolve where they are declared.** A hook set in the scope can reference `--tr-*` tokens (resolved on the theme element) and late-binding values (`currentColor`, `em`, `light-dark()`), but NOT a component's internal variables (`--c`, `--ring`…): those are undefined at the theme element, which makes the hook invalid and the component falls back to classic. For a per-intent effect, declare the hook on the component's public class inside your scope, where its variables exist (next section).
- **Your own `@media` / `@supports` blocks** are fine (same scope selector inside).
- **Nesting** (#290): every theme element starts from classic, so write a theme as if it sat on a classic page. See [Nested themes](#nested-themes).
- **Canvas consumers**: DensityChart (`--trc-s1..8`, `--trc-seq-*`, the chart tick / grid hooks), Map (`--tr-primary`, `success`, `warning`, `danger`, `outline`, `surface`, `on-surface`, `surface-container-high`, `outline-variant`, `on-primary`, `--trc-*`) and the code editors (Monaco palette: the surfaces, on-surface(-variant), outline(-variant), primary, danger, warning, success, `--trc-s*`, `--tr-syntax-*`) resolve their tokens through the browser at the element that draws (`readColorTokens` in `src/lib/resolve-color.ts`, exported from the package): any colour syntax works, `oklch()`, `color-mix()` and `light-dark()` included, and a theme on a subtree reaches them (the Map reads its own element, not `<html>`). They redraw when `data-theme` or `data-truss-theme` changes on the element or any ancestor, or the OS scheme changes. So write those tokens like every other colour, with `light-dark()`, in the scope block: do not restate them as hex in `[data-theme='dark']` / `prefers-color-scheme` blocks: such a block repeats every value in a second syntax, overrides the theme's own declarations and drifts from them. None of the shipped themes has one (#291 removed Architectural's and Tactile's).

### Public component classes and their variables (for component-scoped declarations)

Declare these inside your scope with `@scope`, so they stop at a nested theme, e.g. `@scope (:is(:root, :root *)[data-truss-theme='x'][data-truss-theme]) to ([data-truss-theme]) { :scope:is(:root, :root *)[data-truss-theme='x'][data-truss-theme] .tr-btn { --tr-button-filled-shadow: 0 6px 18px -8px color-mix(in oklab, var(--c) 80%, transparent); } }`. The variables are stable for theme authors:

| Class | Variables defined on it |
| --- | --- |
| `.tr-btn` (Button, and every component built on it) | `--c` fill, `--ct` text-on-surface colour, `--on` text on the fill, `--cc` container, `--on-cc` text on the container; `data-variant`, `data-intent`, `data-size` attributes |
| `.tr-badge` | `--c` intent colour (the dot), `--cc` fill, `--on` text; `data-intent` |
| `.tr-control` (field shell of pickers) | `--ring` (primary, danger when `data-invalid`) |
| `.tr-avatar` (Avatar) | `--cc` fill, `--on` text; `data-size` (`sm`, `md`, `lg`), `data-hue` (0-4) |

`.tr-badge` also carries `data-status` (the status word, trimmed and lower-cased, e.g. `running`) when the Badge has a `status`.

Anything else in a component's `<style>` is private: if you need it, add a hook (a `var(--tr-<hook>, <classic value>)` read in the component, an entry in `scripts/theme-hooks.mjs`, a test) rather than styling the internals.

### Nested themes

A theme element inside another theme renders exactly like that theme on its own page (#290). `src/lib/styles/theme-reset.css`, generated by `scripts/theme-hooks.mjs` and imported by `tokens.css`, runs on every `[data-truss-theme]` element:

- every hook (and every property classic leaves undefined that a shipped theme sets: the chart palettes, the optional `--tr-*-text` colours, a theme's private tokens) is set to `initial`, so each reader falls back to its classic value;
- every base token a theme may set (the list below) gets its classic value back, light and dark (`:root[data-theme='dark']` and the OS preference, exactly as `tokens.css` declares them on `:root`); the density-scaled sizes take the classic value of the nearest `data-density`, which every density element carries as `--tr-classic-*`;
- the chart stylesheet declares its palettes on `[data-truss-theme]` too, and `tokens.css` already re-derives the composed tokens (display font, elevations, focus rings, travel durations) there.

Every reset selector is `:where()`, specificity (0,0,0): it beats only inheritance. The theme's own rules (0,3,0), the `:root` and dark-palette rules on `<html>`, a `data-density` on the same element, reduced motion, forced colours and the touch targets all win over it, so no theme, or one theme on `<html>`, renders exactly as before (`tests/theme-pixels.spec.ts`).

Rules that reach into the theme subtree (density elements inside, `.tr-btn`, `.tr-badge`, `.tr-avatar`) use `@scope (<scope>) to ([data-truss-theme])`, so they stop at a nested theme element. Inside `@scope`, each selector is `:scope` followed by the scope selector (`:scope<scope> .tr-btn`), which keeps it above the theme's own (0,3,0) block; `&` is avoided because browsers count it as `:where(:scope)` (0) while minifiers such as Lightning CSS rewrite it to `:scope` (0,1,0), so its weight would differ between dev and a build. `tests/themes-nested-290.spec.ts` checks every ordered pair of shipped themes in light, dark and OS dark, with density on, around, between and inside the scopes, under reduced motion, forced colours, more contrast and touch targets.

What a nested theme does **not** inherit any more: your own overrides of those tokens or hooks on an ancestor (e.g. `:root { --tr-primary: … }`). They still apply to the top-level theme, or to no theme; to restyle a nested scope, target it, e.g. `[data-truss-theme='classic'] { --tr-primary: … }` after the stylesheets.

When a theme starts setting a token the reset does not know, `node scripts/theme-hooks.mjs` adds it (an unknown `--tr-*` from `tokens.css` that is not theme-settable makes it fail: add it to `SETTABLE` there).

## Every hook

Hooks are undefined by the library; each reader uses the default below as its fallback. Generated from `src/docs/theme-hooks.json` (`node scripts/theme-hooks.mjs` rewrites the JSON; the Themes docs page renders it). The label hooks chain: a role hook (`--tr-table-head-transform`) falls back to the shared one (`--tr-label-transform`), then to the classic value.

Base tokens a theme sets directly (no hook needed): `--tr-font-sans/-mono/-display`, `--tr-display-tracking/-transform`, `--tr-text-*`, `--tr-leading-*`, `--tr-radius-sm/-md/-lg/-pill`, every colour role, `--tr-scrim`, `--tr-syntax-*`, `--tr-type-*`, `--tr-elevation-1..4`, `--tr-shadow-color`, `--tr-ease`, `--tr-dur`, `--tr-dur-fast`, the density-scaled sizes, `--tr-gutter`, `--tr-navbar-h`, and the chart palettes `--trc-s1..8`, `--trc-seq-1..7`, `--trc-div-1..7`.

Derived, never set by a theme: `--tr-chrome-clearance`, the distance from the top of the viewport (or of a Shell) to the bottom of the top chrome, for content placed against that top edge (fixed or absolute at `top: 0`, or a page with a sticky Navbar and no Shell); content laid out in Shell's `main` already starts below the header and needs no inset. Without a Shell it is `calc(var(--tr-chrome-inset, 0px) + var(--tr-navbar-h))` (58px in tactile, 48px without a floating bar), resolved on `:root` and re-derived only on the outermost theme element, so set overrides of `--tr-navbar-h` or `--tr-chrome-inset` there (on `:root` or alongside `data-truss-theme`), not on a descendant. A nested theme inherits it; outside a Shell, a themed island with no theme element above it (on an unthemed page) derives its own value from its own theme. Inside nested Shells, the nearest Shell's header wins. Inside a Shell with a header, Shell sets it to the header's measured height (AppShell's nav row included) once hydrated; the first server paint has the calc.

#### Shape

| Hook | Default (classic) | Read by | What it does |
| --- | --- | --- | --- |
| `--tr-radius-button` | `var(--tr-radius-sm)` | Button, ButtonGroup | Buttons (every variant but FAB), split and menu buttons, the ends of a ButtonGroup. A pill theme sets var(--tr-radius-pill). |
| `--tr-radius-field` | `var(--tr-radius-sm)` | Input, PinInput, Select, base.css | Text fields and pickers: Input, Select trigger, PinInput cells and every `.tr-control` field (Textarea, Combobox, MultiSelect, TagInput, date and time pickers, ColorPicker…). |
| `--tr-radius-control` | `var(--tr-radius-md)` | SegmentedControl | The SegmentedControl track (its options use --tr-radius-control-item). |
| `--tr-radius-control-item` | `var(--tr-radius-sm)` | SegmentedControl | A SegmentedControl option (the raised pill inside the track). |
| `--tr-radius-checkbox` | `var(--tr-radius-sm)` | Checkbox | The Checkbox box. |
| `--tr-radius-switch` | `var(--tr-radius-pill)` | Switch | The Switch track. Its thumb uses --tr-radius-switch-thumb. |
| `--tr-radius-switch-thumb` | `50%` | Switch | The Switch thumb (a square-switch theme sets 1px or 2px). |
| `--tr-radius-badge` | `var(--tr-radius-pill)` | Badge | Badge. A square-badge theme sets var(--tr-radius-sm). |
| `--tr-radius-chip` | `var(--tr-radius-sm)` | Tag | Tag. |
| `--tr-radius-toggle` | `var(--tr-radius-pill)` | ToggleChip | ToggleChip and the chips of ChipGroup. |
| `--tr-radius-avatar` | `50%` | Avatar, AvatarGroup | Avatar (and its image), the AvatarGroup overflow count. |
| `--tr-radius-card` | `var(--tr-radius-md)` | Card, ChartFrame (charts), Panel, StatTile (charts), Widget | Card, Panel, Widget, StatTile and ChartFrame (every chart). |
| `--tr-radius-dialog` | `var(--tr-radius-lg)` | Dialog, Drawer | Dialog (and FormDialog, confirm and prompt dialogs), the inner edge of a Drawer. |
| `--tr-radius-menu` | `var(--tr-radius-md)` | ContextMenu, Menu, Popover, Select | Floating surfaces: Popover (Menu, Select, Combobox, HoverCard and other popups), ContextMenu, submenus. |
| `--tr-radius-tooltip` | `var(--tr-radius-sm)` | TooltipTip | Tooltip bubbles (TooltipTip). |
| `--tr-radius-toast` | `var(--tr-radius-pill)` | Toaster | Toasts. |
| `--tr-radius-item` | `var(--tr-radius-sm)` | CommandPalette, Menu, OptionList, Select, Tree | Rows inside a list surface: Menu items, Select / OptionList options, CommandPalette results, Tree rows. |
| `--tr-radius-nav` | `var(--tr-radius-pill)` | Sidebar | Sidebar items. (NavLink uses --tr-radius-nav-link.) |
| `--tr-radius-nav-link` | `var(--tr-radius-md)` | NavLink | NavLink (the navbar link style). |
| `--tr-radius-tab` | `var(--tr-radius-sm) var(--tr-radius-sm) 0 0` | NavLink, Tabs | A line-variant Tab (the top corners). A segmented-pill theme sets var(--tr-radius-pill). |
| `--tr-radius-kbd` | `var(--tr-radius-sm)` | Kbd | Kbd keys. |
| `--tr-radius-progress` | `3px` | ProgressBar | ProgressBar track and fill. |
| `--tr-slider-rail-radius` | `2px` | Slider | Corners of the Slider rail and its fill. |
| `--tr-slider-thumb-radius` | `50%` | Slider | The Slider thumb (a square-control theme sets 1px or 2px). |

#### Surfaces

| Hook | Default (classic) | Read by | What it does |
| --- | --- | --- | --- |
| `--tr-canvas` | `var(--tr-surface)` | Shell, base.css | The page background behind everything (body and .tr-root). A theme with raised cards on a tinted canvas sets it below --tr-surface. |
| `--tr-card-bg` | `var(--tr-surface-container-low)` | Card, ChartFrame (charts), Panel, Widget | Card, Panel, Widget and ChartFrame fill. |
| `--tr-card-border-color` | `var(--tr-outline-variant)` | Card, ChartFrame (charts), Panel, Widget | The 1px border of Card, Panel, Widget and ChartFrame. A borderless theme sets transparent and draws the edge in the shadow. |
| `--tr-card-shadow` | `none` | Card, ChartFrame (charts) | The shadow of a Card with no elevation set, and of ChartFrame (Panel keeps var(--tr-elevation-1)). A theme where every card is raised sets e.g. var(--tr-elevation-1). |
| `--tr-overlay-bg` | `var(--tr-surface-container-low)` | ContextMenu, Dialog, Drawer, Menu, Popover | Fill of floating surfaces: Popover (and everything built on it), ContextMenu, submenus, Dialog, Drawer. |
| `--tr-card-header-bg` | `var(--tr-surface-container)` | Card, Panel | Fill of the Card and Panel header. A ruled theme sets var(--tr-card-bg) so the header is part of the plate. |
| `--tr-dialog-header-bg` | `var(--tr-surface-container)` | Dialog, Drawer | Fill of the Dialog and Drawer header. |
| `--tr-toast-bg` | `var(--tr-surface-container-highest)` | Toaster | Fill of a toast (Toaster). Keep var(--tr-on-surface) at 4.5:1 on it. |
| `--tr-toast-border-color` | `var(--tr-outline-variant)` | Toaster | The 1px border of a toast; transparent when the elevation draws the edge. |
| `--tr-toast-color-scheme` | `inherit` | Toaster | The colour scheme a toast is drawn in. var(--tr-color-scheme-inverse) draws it inverse: every light-dark() colour inside it (fill, text, glyph, buttons, focus ring) resolves to the other scheme. Only colours written with light-dark() follow it (a theme's; classic's hex palette and --tr-shadow-color do not), so set it only in a theme that writes every colour role that way. Ignored under forced colours. |
| `--tr-field-bg` | `var(--tr-surface-container-low)` | Input, PinInput, Select, base.css | Resting fill of fields (Input, Select, .tr-control fields). |
| `--tr-field-bg-hover` | `var(--tr-surface-container)` | Input, PinInput, Select, base.css | Hovered and focused field fill. |
| `--tr-field-border-color` | `var(--tr-outline-variant)` | Input, PinInput, Select, base.css | Resting field border colour. |
| `--tr-field-border-color-hover` | `var(--tr-outline)` | Input, PinInput, Select, base.css | Hovered field border colour. |
| `--tr-field-shadow` | `none` | Input, PinInput, Select, base.css | Resting field shadow: a sunken well is e.g. `inset 0 1px 2px <tint>, inset 0 0 0 1px <hairline>`. |
| `--tr-field-shadow-focus` | `inset 0 -2px 0 var(--tr-primary), var(--tr-focus-ring)` | Input, PinInput, Select, base.css | Focused field shadow (box-shadow list). The default is the 2px primary bottom bar plus the focus ring. An invalid field uses --tr-field-shadow-focus-invalid. |
| `--tr-field-shadow-focus-invalid` | `inset 0 -2px 0 var(--tr-danger), 0 0 0 2px var(--tr-surface), 0 0 0 4px var(--tr-danger)` | base.css | Focused invalid field shadow (Input uses its own softer danger ring: --tr-input-shadow-focus-invalid). |
| `--tr-input-shadow-focus-invalid` | `inset 0 -2px 0 var(--tr-danger), 0 0 0 3px color-mix(in srgb, var(--tr-danger) 30%, transparent)` | Input | Focused invalid Input shadow. |
| `--tr-field-border-color-focus` | `var(--tr-primary)` | Input, PinInput, Select, base.css | Border colour of a focused field (Input, Select, PinInput, every `.tr-control` field: Textarea, NumberInput, the pickers…), e.g. the focus signal. An invalid field keeps its danger border. |
| `--tr-field-shadow-invalid` | `var(--tr-field-shadow, none)` | Input, PinInput, Select, base.css | Shadow of an invalid field at rest (before focus), e.g. a 3px danger edge `inset 3px 0 0 var(--tr-danger)`. Focused, it uses --tr-field-shadow-focus-invalid (--tr-input-shadow-focus-invalid for Input). |
| `--tr-track-shadow` | `none` | ProgressBar, SegmentedControl, Switch | Sunken tracks and wells: the SegmentedControl track, the Switch track and the ProgressBar track. |
| `--tr-chrome-bg` | `var(--tr-surface-container-low)` | AppShell, Navbar, Sidebar | App chrome fill: Navbar and Sidebar. For glass, set a translucent colour and --tr-chrome-backdrop; under prefers-reduced-transparency the components switch to --tr-chrome-bg-opaque. |
| `--tr-chrome-bg-opaque` | `var(--tr-surface-container-low)` | AppShell, Navbar, Sidebar | The opaque fill Navbar and Sidebar use under prefers-reduced-transparency: reduce (and where backdrop-filter is unsupported). |
| `--tr-chrome-backdrop` | `none` | AppShell, Navbar, Sidebar | backdrop-filter of Navbar and Sidebar, e.g. `blur(18px) saturate(1.4)`. Dropped under reduced transparency. |
| `--tr-chrome-border-color` | `var(--tr-outline-variant)` | AppShell, Navbar, Sidebar | The rule under the Navbar and beside the Sidebar. |
| `--tr-chrome-inset` | `0px` | AppShell, Navbar, Sidebar | Floating chrome: the margin around the Navbar (top and sides) and the Sidebar (every side), so they float as panels over --tr-canvas. A sticky Navbar sticks this far from the top. |
| `--tr-chrome-radius` | `0` | AppShell, Navbar, Sidebar | Corners of the Navbar and the Sidebar (pair it with --tr-chrome-inset for floating panels). |
| `--tr-chrome-shadow` | `var(--tr-elevation-1) (Navbar), none (Sidebar)` | Navbar, Sidebar | Shadow of the Navbar (an elevated one; `elevated={false}` still removes it) and of the Sidebar, e.g. var(--tr-elevation-2) for a floating panel. |

#### Type

| Hook | Default (classic) | Read by | What it does |
| --- | --- | --- | --- |
| `--tr-display-weight` | `700 (600 for the Dialog title)` | Dialog, Heading, Hero, PageHeader, Stat, StatTile (charts) | Weight of display text: Heading, PageHeader and Hero titles, Stat and StatTile values, the Dialog title. |
| `--tr-display-axes` | `normal` | Dialog, Heading, Hero, PageHeader, Stat, StatTile (charts) | font-variation-settings for display text, e.g. `'wdth' 112` or `'SOFT' 100, 'opsz' 96`. |
| `--tr-text-title` | `var(--tr-text-xl)` | PageHeader | PageHeader title size. |
| `--tr-text-stat` | `var(--tr-text-2xl)` | Stat | Stat value size (size md; lg uses --tr-text-stat-lg). |
| `--tr-text-stat-lg` | `var(--tr-text-3xl)` | Stat | Stat value size at size lg. |
| `--tr-label-font` | `per role` | Badge, Breadcrumbs, DataTable, Menu, Sidebar, Stat, Table | Shared micro-label family. Read (through each role hook) by table headers (DataTable, Table), Breadcrumbs, Badge, Stat labels, and the section headings of Menu and Sidebar. Each role has its own hook that falls back to this one, then to its 1.x value. |
| `--tr-label-transform` | `per role` | Badge, Breadcrumbs, DataTable, Stat, Table | Shared micro-label text-transform, e.g. uppercase. |
| `--tr-label-tracking` | `per role` | Badge, Breadcrumbs, DataTable, Menu, Sidebar, Stat, Table | Shared micro-label letter-spacing, e.g. 0.09em. |
| `--tr-label-size` | `per role` | Badge, Breadcrumbs, DataTable, Menu, Sidebar, Stat, Table | Shared micro-label font size, e.g. 10.5px. |
| `--tr-label-weight` | `per role` | Badge, DataTable, Table | Shared micro-label weight. |
| `--tr-table-head-font` | `inherit` | DataTable, Table | DataTable and Table header cells: family (then --tr-label-font). |
| `--tr-table-head-transform` | `inherit` | DataTable, Table | Table header text-transform (then --tr-label-transform). |
| `--tr-table-head-tracking` | `0.02em (DataTable), inherit (Table)` | DataTable, Table | Table header letter-spacing (then --tr-label-tracking). |
| `--tr-table-head-size` | `var(--tr-text-sm)` | DataTable, Table | Table header size (then --tr-label-size). |
| `--tr-table-head-weight` | `700 (DataTable), 600 (Table)` | DataTable, Table | Table header weight (then --tr-label-weight). |
| `--tr-crumb-font` | `inherit` | Breadcrumbs | Breadcrumbs family (then --tr-label-font). Unset, the trail inherits the page font. |
| `--tr-crumb-transform` | `inherit` | Breadcrumbs | Breadcrumbs text-transform (then --tr-label-transform). |
| `--tr-crumb-tracking` | `inherit` | Breadcrumbs | Breadcrumbs letter-spacing (then --tr-label-tracking). |
| `--tr-crumb-size` | `var(--tr-text-md)` | Breadcrumbs | Breadcrumbs size (then --tr-label-size). |
| `--tr-badge-font` | `var(--tr-font-display)` | Badge | Badge family (then --tr-label-font). |
| `--tr-badge-transform` | `var(--tr-display-transform)` | Badge | Badge text-transform (then --tr-label-transform). |
| `--tr-badge-tracking` | `var(--tr-display-tracking)` | Badge | Badge letter-spacing (then --tr-label-tracking). |
| `--tr-badge-size` | `var(--tr-text-sm)` | Badge | Badge size (then --tr-label-size). |
| `--tr-badge-weight` | `600` | Badge | Badge weight (then --tr-label-weight). |
| `--tr-chip-font` | `var(--tr-font-display)` | Tag, ToggleChip | Tag and ToggleChip label family. Small UI text: a theme sets it to the UI face (`var(--tr-font-sans)`), not its display face (#295). |
| `--tr-chip-tracking` | `var(--tr-display-tracking)` | Tag, ToggleChip | Tag and ToggleChip letter-spacing; never negative at this size (#295). |
| `--tr-chip-transform` | `var(--tr-display-transform)` | Tag, ToggleChip | Tag and ToggleChip text-transform. |
| `--tr-nav-link-font` | `var(--tr-font-display, var(--tr-font-sans))` | NavLink | NavLink family (#295). |
| `--tr-nav-link-tracking` | `var(--tr-display-tracking, normal)` | NavLink | NavLink letter-spacing; never negative at this size (#295). |
| `--tr-nav-link-transform` | `var(--tr-display-transform, none)` | NavLink | NavLink text-transform. |
| `--tr-bottom-nav-font` | `var(--tr-font-display, var(--tr-font-sans))` | BottomNav | BottomNav label family (#295). |
| `--tr-list-lead-font` | `var(--tr-font-display, var(--tr-font-sans))` | ListItem | The ListItem lead-in family (#295). |
| `--tr-eyebrow-font` | `var(--tr-font-display, var(--tr-font-sans))` | Eyebrow | Eyebrow and Overline family (#295). |
| `--tr-stat-label-font` | `inherit` | Stat | Stat label family (then --tr-label-font). |
| `--tr-stat-label-transform` | `inherit` | Stat | Stat label text-transform (then --tr-label-transform). |
| `--tr-stat-label-tracking` | `inherit` | Stat | Stat label letter-spacing (then --tr-label-tracking). |
| `--tr-stat-label-size` | `var(--tr-text-md)` | Stat | Stat label size (then --tr-label-size). |
| `--tr-heading-label-font` | `inherit` | Menu, Sidebar | Section headings inside Menu and Sidebar: family (then --tr-label-font). |
| `--tr-heading-label-tracking` | `0.06em` | Menu, Sidebar | Menu and Sidebar section heading letter-spacing (then --tr-label-tracking). |
| `--tr-heading-label-size` | `var(--tr-text-xs)` | Menu, Sidebar | Menu and Sidebar section heading size (then --tr-label-size). |

#### States

| Hook | Default (classic) | Read by | What it does |
| --- | --- | --- | --- |
| `--tr-focus-color` | `var(--tr-primary)` | Tree, tokens.css | The band colour of --tr-focus-ring and --tr-focus-ring-inset (composed by tokens.css on :root and on every [data-truss-theme] element). Keep it at 3:1 against every surface. For a glow, override --tr-focus-ring itself (see the authoring guide). |
| `--tr-row-hover-bg` | `var(--tr-surface-container-low)` | DataTable | Hovered DataTable row. |
| `--tr-row-selected-bg` | `color-mix(in srgb, var(--tr-primary-container) 55%, transparent)` | DataTable, Tree | The selected (active) DataTable row (and the selected Tree row, unless --tr-tree-selected-bg is set). |
| `--tr-row-selected-edge` | `inset 3px 0 0 var(--tr-primary)` | DataTable, Tree | box-shadow on the first cell of the selected DataTable row (the edge bar; also the selected Tree row unless --tr-tree-selected-edge is set). none for a band without a bar. |
| `--tr-row-checked-bg` | `color-mix(in srgb, var(--tr-primary-container) 70%, transparent)` | DataTable | A checked (multi-selected) DataTable row. |
| `--tr-row-radius` | `0` | DataTable | Rounds the ends of a hovered, selected or checked DataTable row (the band is painted on the cells, so its first and last cell take the corners). e.g. 12px for a rounded selection band. |
| `--tr-row-rule-color` | `var(--tr-outline-variant)` | DataTable | The rule under every DataTable body row; a soft theme sets a hairline. |
| `--tr-table-inset` | `0px` | DataTable | A length: the DataTable scroller is padded this much at the sides and the bottom inside its frame, e.g. 8px, so a rounded selection band (--tr-row-radius) clears the frame (in a Card or on its own). The top stays flush, so the sticky header still meets the frame; with width="fill" the columns share the width inside the padding (the content box, re-measured when a theme switch changes only the padding), so the inset never adds horizontal overflow. |
| `--tr-nav-current-bg` | `var(--tr-primary-container)` | Sidebar | The current Sidebar item fill. |
| `--tr-nav-current-color` | `var(--tr-on-primary-container)` | Sidebar | The current Sidebar item text colour. |
| `--tr-nav-current-shadow` | `none` | Sidebar | The current Sidebar item shadow: an edge bar (`inset 3px 0 0 <signal>`) or a raise (`var(--tr-elevation-1)`). |
| `--tr-nav-current-weight` | `700` | NavLink, Sidebar | Weight of the current Sidebar item and the current-page NavLink. |
| `--tr-nav-link-current-bg` | `color-mix(in srgb, var(--tr-primary) 12%, transparent)` | NavLink | The current-page NavLink tint. |
| `--tr-nav-link-current-shadow` | `none` | NavLink | The current-page NavLink shadow, e.g. an underline `inset 0 -2px 0 <signal>`; keyboard focus still shows the focus ring. |
| `--tr-tab-indicator-color` | `var(--tr-primary)` | NavLink, Tabs | The selected line-Tab underline (and the document tab top bar). transparent hides it. |
| `--tr-tab-indicator-height` | `3px` | NavLink, Tabs | The selected line-Tab underline thickness. |
| `--tr-tab-selected-color` | `var(--tr-primary-text, var(--tr-primary))` | NavLink, Tabs | Selected line-Tab label colour (not the document variant: see --tr-tab-document-selected-color). |
| `--tr-tab-document-selected-color` | `var(--tr-primary-text, var(--tr-primary))` | Tabs | Selected document-Tab label colour. The selected document tab sits on the sheet (--tr-surface), so keep it at 4.5:1 there; the line/pill --tr-tab-selected-color, -bg and -shadow do not reach it. |
| `--tr-tab-selected-bg` | `none` | NavLink, Tabs | Selected line-Tab fill (a segmented-pill theme sets a raised surface). |
| `--tr-tab-selected-shadow` | `none` | NavLink, Tabs | Selected line-Tab shadow (e.g. var(--tr-elevation-1)); keyboard focus still shows the focus ring. |
| `--tr-tabs-rule-color` | `var(--tr-outline-variant)` | Tabs | The rule under a line tab list. transparent removes it. |
| `--tr-tabs-track-bg` | `none` | NavList, Tabs | Fill behind a line tab list (a segmented track). |
| `--tr-tabs-track-shadow` | `inset 0 -1px 0 var(--tr-tabs-rule-color, var(--tr-outline-variant))` | NavList, Tabs | The whole box-shadow of a line tab list. The default draws the rule; a segmented-pill theme sets a sunken well (and usually --tr-tabs-track-bg, -radius and -padding). |
| `--tr-tabs-track-radius` | `0` | NavList, Tabs | Corners of the tab list track. |
| `--tr-tabs-track-padding` | `0 0 1px` | AppShell, NavList, Tabs | Padding of the tab list track (the 1px keeps the underline on the rule). |
| `--tr-tabs-track-width` | `auto` | NavList, Tabs | Width of the tab list track (never wider than its container; it scrolls when the tabs do not fit). A segmented-pill theme sets max-content so the track hugs its tabs instead of spanning the row. |
| `--tr-tab-hover-bg` | `var(--tr-surface-container-high)` | NavLink, Tabs | Hovered line or pill Tab fill (also over the selected tab). |
| `--tr-segment-selected-bg` | `var(--tr-surface)` | SegmentedControl | The raised pill behind the checked SegmentedControl option. |
| `--tr-segment-selected-shadow` | `var(--tr-elevation-1)` | SegmentedControl | Shadow of the checked SegmentedControl pill; keyboard focus shows the focus ring instead. |
| `--tr-segment-selected-color` | `var(--tr-primary-text, var(--tr-primary))` | SegmentedControl | Label colour of the checked SegmentedControl option. An inverted pill (--tr-segment-selected-bg: var(--tr-on-surface)) sets var(--tr-surface). |
| `--tr-item-hover-bg` | `var(--tr-surface-container-highest)` | CommandPalette, Menu, OptionList, Select | The highlighted Menu item, the active Select / OptionList option and the active CommandPalette result. |
| `--tr-button-filled-shadow` | `var(--tr-elevation-1)` | Button | Resting shadow of a filled Button (a glow theme sets a coloured lift). |
| `--tr-button-filled-image` | `none` | Button | background-image over a filled Button’s fill, e.g. a sheen `linear-gradient(180deg, oklch(1 0 0 / .12), oklch(0 0 0 / .08))`. Per-intent tints can be declared on `.tr-btn` itself (see the guide). |
| `--tr-button-sheen` | `transparent` | Button | A filled Button blends from its fill into this colour toward its end (a 120deg gradient from 30%), e.g. `.tr-btn[data-intent='primary'] { --tr-button-sheen: <brand sheen> }` per intent, or in the theme scope for every intent. No --c needed. |
| `--tr-button-tonal-shadow` | `none` | Button | Resting shadow of a tonal Button: depth, e.g. a bevel `inset 0 1px 0 <highlight>` and a lift `0 1px 2px <shade>`. |
| `--tr-button-outlined-shadow` | `none` | Button | Resting shadow of an outlined Button (its 1px border stays): a bevel and a lift, as --tr-button-tonal-shadow. |
| `--tr-button-sweep` | `none` | Button | A highlight that sweeps once across a filled Button on hover: a background image three times the button width, e.g. `linear-gradient(105deg, transparent 35%, oklch(1 0 0 / .28) 50%, transparent 65%)`. Timed by --tr-button-sweep-dur; no travel under reduced motion. |
| `--tr-badge-dot-shadow` | `none` | Badge | box-shadow of a Badge's status dot, e.g. a glow `0 0 8px var(--c)` declared on `.tr-badge` (where `--c`, the intent colour, exists). |
| `--tr-badge-dot-animation` | `none` | Badge | animation of a Badge's status dot, e.g. a pulse on `.tr-badge[data-status='running']` with the theme's own @keyframes. Always off under prefers-reduced-motion. |
| `--tr-avatar-image` | `none` | Avatar | background-image over an Avatar’s fill (`--cc` on `.tr-avatar`), e.g. a gradient `linear-gradient(135deg, var(--cc), …)` declared on `.tr-avatar`. |
| `--tr-avatar-ring` | `none` | Avatar | box-shadow of an Avatar, e.g. a two-tone ring `0 0 0 2px var(--tr-surface), 0 0 0 4px <brand>`. |
| `--tr-press-scale` | `0.02` | Button | How much a pressed Button shrinks (scale = 1 - this × --tr-motion-distance). |
| `--tr-press-transform` | `scale(calc(1 - var(--tr-press-scale, 0.02) * var(--tr-motion-distance)))` | Button | The whole transform of a pressed Button. A theme that presses down instead of shrinking sets `translateY(calc(1px * var(--tr-motion-distance)))` (multiply by --tr-motion-distance so reduced motion keeps it still). |
| `--tr-item-active-shadow` | `none (CommandPalette: inset 2px 0 0 var(--tr-primary))` | CommandPalette, Menu, OptionList, Select | box-shadow of the highlighted row in a list surface: the hovered or submenu-open Menu item (keyboard focus keeps the focus ring), the active Select / OptionList option, the active CommandPalette result. An edge bar is `inset 2px 0 0 <signal>`. |
| `--tr-item-hover-color` | `var(--tr-on-surface) (Menu, CommandPalette), inherit (Select, OptionList)` | CommandPalette, Menu, OptionList, Select | Text colour of the highlighted row in a list surface (the --tr-item-hover-bg row): pair it with that fill, e.g. var(--tr-on-primary-container) on var(--tr-primary-container). A danger Menu item uses --tr-item-danger-hover-color. |
| `--tr-item-danger-hover-bg` | `var(--tr-item-hover-bg, var(--tr-surface-container-highest))` | Menu | Fill of a highlighted danger Menu item, e.g. var(--tr-danger-container). |
| `--tr-item-danger-hover-color` | `var(--tr-danger)` | Menu | Text colour of a highlighted danger Menu item, e.g. var(--tr-on-danger-container). |
| `--tr-tree-selected-bg` | `color-mix(in srgb, var(--tr-primary-container) 60%, transparent)` | Tree | The selected Tree row fill (then --tr-row-selected-bg, so one setting styles table and tree selection). |
| `--tr-tree-selected-edge` | `inset 3px 0 0 var(--tr-primary)` | Tree | box-shadow of the selected Tree row, its edge bar (then --tr-row-selected-edge). none for a band without a bar. |
| `--tr-slider-rail-bg` | `var(--tr-surface-container-highest)` | Slider | The Slider rail (the unfilled track). |
| `--tr-slider-rail-shadow` | `inset 0 0 0 1px var(--tr-outline-variant)` | Slider | box-shadow of the Slider rail: the default draws a 1px hairline; a sunken theme sets an inset well, a flat one none. |
| `--tr-slider-fill` | `var(--tr-primary)` | Slider | The filled part of the Slider rail (the thumb keeps --tr-primary). |
| `--tr-switch-thumb-bg` | `var(--tr-outline)` | Switch | The Switch thumb when off (background shorthand: a gradient works, e.g. a lit bead `radial-gradient(circle at 35% 30%, #fff, #eee)`). |
| `--tr-switch-thumb-bg-on` | `var(--tr-on-primary)` | Switch | The Switch thumb when on. |
| `--tr-switch-thumb-shadow` | `none` | Switch | Shadow of the Switch thumb (e.g. a drop shadow so a light thumb reads on a light track). |

#### Motion

| Hook | Default (classic) | Read by | What it does |
| --- | --- | --- | --- |
| `--tr-ease-spring` | `var(--tr-ease)` | Button, RadioGroup, Switch | Easing of travel that may overshoot: the Switch thumb, the RadioGroup dot and the Button press. A linear() spring goes here. Reduced motion already collapses travel (--tr-dur-move), so a spring needs no media query. |
| `--tr-dur-travel` | `var(--tr-dur)` | tokens.css | A theme’s travel duration. tokens.css derives --tr-dur-move from it (and collapses it under reduced motion), so set this, never --tr-dur-move, in a theme. |
| `--tr-dur-travel-fast` | `var(--tr-dur-fast)` | tokens.css | A theme’s short travel duration; --tr-dur-move-fast derives from it. |
| `--tr-indicator-slide` | `0` | SegmentedControl, Tabs | 1 makes the selected line-Tab pill (--tr-tab-selected-bg / -shadow) and the checked SegmentedControl pill slide to the new option on --tr-ease-spring over --tr-dur-move; 0 moves them instantly. Reduced motion collapses the slide. |
| `--tr-press-dur` | `var(--tr-dur-move-fast)` | Button | Duration of the Button press (going down). With --tr-release-dur a theme presses quickly and springs back slowly. |
| `--tr-press-ease` | `var(--tr-ease-spring, var(--tr-ease))` | Button | Easing of the Button press (going down), e.g. var(--tr-ease) so only the release overshoots. |
| `--tr-release-dur` | `var(--tr-dur-move-fast)` | Button | Duration of the Button release (springing back), e.g. var(--tr-dur-move). |
| `--tr-release-ease` | `var(--tr-ease-spring, var(--tr-ease))` | Button | Easing of the Button release. |
| `--tr-dialog-enter-dur` | `var(--tr-dur)` | Dialog, Drawer | Duration of the Dialog pop-in and the Drawer slide-in (e.g. a soft 520ms spring). Reset it under prefers-reduced-motion if it is long: only the fade remains then. |
| `--tr-dialog-enter-ease` | `var(--tr-ease)` | Dialog, Drawer | Easing of the Dialog and Drawer entrance; a linear() soft spring goes here. |
| `--tr-dialog-enter-y` | `8px` | Dialog | How far a Dialog rises as it enters (scaled by --tr-motion-distance, so 0 under reduced motion). |
| `--tr-dialog-enter-scale` | `0.02` | Dialog | How much smaller a Dialog starts (scale = 1 - this × --tr-motion-distance). |
| `--tr-popup-enter-dur` | `var(--tr-dur)` | Popover | Duration of the Popover entrance (Menu, Select, Combobox, HoverCard and other popups). |
| `--tr-popup-enter-ease` | `var(--tr-ease)` | Popover | Easing of the Popover entrance; a spring makes it pop. |
| `--tr-popup-enter-y` | `-4px` | Popover | Vertical travel of the Popover entrance (scaled by --tr-motion-distance). |
| `--tr-popup-enter-scale` | `0` | Popover | How much smaller a Popover starts (scale = 1 - this × --tr-motion-distance), e.g. 0.08 for a pop-in. |
| `--tr-toast-enter-dur` | `160ms` | Toaster | Duration of the toast entrance (a CSS animation; the exit stays a 160ms fade and slide). Under prefers-reduced-motion the entrance is the classic 160ms fade whatever this says. |
| `--tr-toast-enter-ease` | `cubic-bezier(0.33, 1, 0.68, 1)` | Toaster | Easing of the toast entrance; a linear() spring makes it bounce. |
| `--tr-toast-enter-y` | `16px` | Toaster | How far a toast rises as it enters (scaled by --tr-motion-distance). |
| `--tr-toast-enter-scale` | `0` | Toaster | How much smaller a toast starts (scale = 1 - this × --tr-motion-distance). |
| `--tr-button-sweep-dur` | `700ms` | Button | How long the --tr-button-sweep highlight takes to cross a filled Button (× --tr-motion-distance, so 0 under reduced motion). |
| `--tr-load-dur` | `0s` | LineChart (charts), Sparkline (charts), StatTile (charts) | The opt-in load orchestration: when a chart mounts, LineChart lines and Sparklines draw in along their length and LineChart areas rise; a StatTile with a numeric value counts up from 0 (its accessible name and the server render carry the final value from the start). 0s (classic) is off; × --tr-motion-distance, so off under reduced motion. |
| `--tr-load-ease` | `var(--tr-ease)` | Dashboard, LineChart (charts), PageHeader, Sparkline (charts), StatTile (charts) | Easing of the load orchestration, e.g. an ease-out `cubic-bezier(0.16, 1, 0.3, 1)`. |
| `--tr-rise-dur` | `0s` | Dashboard, PageHeader, StatTile (charts) | The opt-in entry rise of repeated content: a StatTile, each Dashboard widget and the PageHeader parts (breadcrumbs, title, subtitle, actions, toolbar) fade in and rise 14px over this duration when they mount, eased by --tr-load-ease, and always end at rest. 0s (classic) is off; × --tr-motion-distance, so off under reduced motion. A StatTile or PageHeader inside a Dashboard widget rises with the widget, not again. |
| `--tr-stagger-step` | `0s` | Dashboard, PageHeader, StatTile (charts) | The opt-in stagger: each repeated item starts its entry this long after the one before it. A StatTile counts its place among its siblings (capped at the 8th) and delays its rise and its count-up; Dashboard widgets go in reading order (capped at the 12th); the PageHeader parts in reading order. 0s (classic) is off; × --tr-motion-distance, so off under reduced motion. |

#### Charts

| Hook | Default (classic) | Read by | What it does |
| --- | --- | --- | --- |
| `--tr-chart-grid-color` | `var(--tr-outline-variant)` | BarChart (charts), DensityChart (charts), Histogram (charts), LineChart (charts), ScatterChart (charts) | Gridlines of BarChart, LineChart, ScatterChart, Histogram. |
| `--tr-chart-grid-opacity` | `0.6` | BarChart (charts), DensityChart (charts), Histogram (charts), LineChart (charts), ScatterChart (charts) | Gridline opacity. |
| `--tr-chart-grid-dash` | `none` | BarChart (charts), Histogram (charts), LineChart (charts), ScatterChart (charts) | Gridline stroke-dasharray, e.g. `2 4`. |
| `--tr-chart-tick-color` | `var(--tr-on-surface-variant)` | BarChart (charts), DensityChart (charts), Histogram (charts), LineChart (charts), ScatterChart (charts) | Axis tick labels. |
| `--tr-chart-key-radius` | `2px` | ChartFrame (charts) | Legend swatches in ChartFrame. |
| `--tr-chart-tick-font` | `inherit` | BarChart (charts), DensityChart (charts), Histogram (charts), LineChart (charts), ScatterChart (charts) | Axis tick label family, e.g. var(--tr-font-mono). DensityChart's canvas reads it too (falling back to --tr-font-sans). |
| `--tr-chart-axis-color` | `none` | BarChart (charts), DensityChart (charts), Histogram (charts), LineChart (charts), ScatterChart (charts) | The axis lines along the left and bottom edge of the plot in BarChart, LineChart, Histogram and ScatterChart (and DensityChart's canvas). Classic draws none (the gridlines carry the scale); e.g. var(--tr-on-surface) for ink axes. |
| `--tr-chart-axis-width` | `1` | BarChart (charts), DensityChart (charts), Histogram (charts), LineChart (charts), ScatterChart (charts) | Stroke width of the axis lines (a number, in px), when --tr-chart-axis-color draws them. |
| `--tr-chart-bar-radius` | `4` | BarChart (charts), Histogram (charts) | Corner radius (px) of the data end of BarChart and Histogram bars; 0 for square bars. Read from script at the plot (and again on a theme change), so it takes a number, not a var(). |
| `--tr-chart-legend-radius` | `var(--tr-radius-sm)` | ChartFrame (charts) | Corners of the ChartFrame legend buttons (the series toggles); var(--tr-radius-pill) for pills. |
| `--tr-chart-legend-bg` | `none` | ChartFrame (charts) | Fill of the ChartFrame legend buttons. |
| `--tr-chart-legend-bg-hover` | `var(--tr-chart-legend-bg, none)` | ChartFrame (charts) | Fill of a hovered ChartFrame legend button. |
| `--tr-chart-legend-color` | `var(--tr-on-surface-variant)` | ChartFrame (charts) | Text colour of the ChartFrame legend buttons. Keep it at 4.5:1 on --tr-chart-legend-bg. |
| `--tr-chart-legend-weight` | `normal` | ChartFrame (charts) | Font weight of the ChartFrame legend buttons. |
| `--tr-chart-legend-height` | `auto` | ChartFrame (charts) | Height of the ChartFrame legend buttons, e.g. 32px for pills. |
| `--tr-chart-legend-padding` | `2px 4px` | ChartFrame (charts) | Padding of the ChartFrame legend buttons. |
| `--tr-chart-legend-gap` | `4px 12px` | ChartFrame (charts) | Gap between the ChartFrame legend buttons (row, column). |
| `--tr-chart-key-width` | `10px` | ChartFrame (charts) | Width of a ChartFrame legend swatch (a line swatch is wider than tall, e.g. 14px by 6px). |
| `--tr-chart-key-height` | `10px` | ChartFrame (charts) | Height of a ChartFrame legend swatch. |
| `--tr-chart-line-width` | `2` | LineChart (charts) | Stroke width of LineChart series lines. |
| `--tr-chart-line-glow` | `none` | LineChart (charts) | filter on LineChart series lines; currentColor is the series colour there, e.g. `drop-shadow(0 4px 8px color-mix(in oklab, currentColor 45%, transparent))`. |
| `--tr-chart-area-opacity` | `0.14` | LineChart (charts) | Fill opacity of an unstacked LineChart area (a stacked area keeps 0.55). |
| `--tr-chart-area-fade` | `none` | LineChart (charts) | mask-image of an unstacked LineChart area, e.g. `linear-gradient(#000 10%, transparent)` to fade it toward the baseline. |
| `--tr-stat-tile-bg` | `var(--tr-surface-container-low)` | StatTile (charts) | StatTile fill (corners: --tr-radius-card). |
| `--tr-stat-tile-border-color` | `var(--tr-outline-variant)` | StatTile (charts) | The 1px StatTile border; transparent for a borderless tile. |
| `--tr-stat-tile-shadow` | `none` | StatTile (charts) | StatTile shadow. |
| `--tr-stat-featured-bg` | `var(--tr-primary-container)` | StatTile (charts) | Fill of a `featured` StatTile (the headline number). |
| `--tr-stat-featured-image` | `none` | StatTile (charts) | background-image over the featured StatTile fill, e.g. radial glows. |
| `--tr-stat-featured-color` | `var(--tr-on-primary-container)` | StatTile (charts) | Text, delta and trend-line colour of a featured StatTile. Keep it at 4.5:1 on the fill and the image. |
| `--tr-stat-featured-border-color` | `transparent` | StatTile (charts) | Border colour of a featured StatTile. |
| `--tr-stat-featured-shadow` | `none` | StatTile (charts) | Shadow of a featured StatTile, e.g. a brand glow. |
| `--tr-stat-featured-value-size` | `var(--trc-stat-value-size, 28px)` | StatTile (charts) | Value size of a featured StatTile (size md and auto; sm keeps its own). |

## Mockup treatments → hooks

Each direction sheet's "What changes vs Truss 1.x" table, plus the treatments in its console, mapped to what to set. "Token" = a base token set directly in the scope.

### Shared by all three

| Treatment | Set |
| --- | --- |
| New palette, surfaces, outline, scrim (light + dark) | the colour tokens, with `light-dark()` |
| Display face for page titles, stat values, dialog titles | token `--tr-font-display`; `--tr-display-weight`, `--tr-display-axes` (`'wdth' 112`, `'SOFT' 100, 'opsz' 96`…), token `--tr-display-tracking` (clamped to 0 below 16px, see the rules above); small UI text opts out with `--tr-chip-*`, `--tr-nav-link-*`, `--tr-bottom-nav-font`, `--tr-list-lead-font`, `--tr-eyebrow-font`; sizes `--tr-text-title` (PageHeader), `--tr-text-stat` / `--tr-text-stat-lg` (Stat), `--trc-stat-value-size` (StatTile) |
| UI and mono faces | tokens `--tr-font-sans`, `--tr-font-mono` + the theme's `-fonts.css` |
| Radius scale | tokens `--tr-radius-sm/-md/-lg/-pill`, then per-role hooks `--tr-radius-*` |
| Elevation recipes | tokens `--tr-elevation-1..4` |
| Motion curve and durations | tokens `--tr-ease`, `--tr-dur`, `--tr-dur-fast`; hooks `--tr-dur-travel(-fast)`, `--tr-ease-spring` |
| Focus colour | `--tr-focus-color` (+ override `--tr-focus-ring` for a glow) |
| Viz palette (`--tr-viz-1..4` in the mockups) | tokens `--trc-s1..8` (any colour syntax, `light-dark()` included: see canvas consumers) |
| Table header / breadcrumb / badge / KPI-label micro-labels | `--tr-label-font/-transform/-tracking/-size/-weight`, overridden per role with `--tr-table-head-*`, `--tr-crumb-*`, `--tr-badge-*`, `--tr-stat-label-*`, `--tr-heading-label-*` |
| Row heights and control heights per density | density-scaled tokens in the density blocks |

### Architectural (structure is the ornament)

| Treatment | Set |
| --- | --- |
| Radii 2 / 3 / 4px | tokens `--tr-radius-sm: 2px; --tr-radius-md: 3px; --tr-radius-lg: 4px` |
| Square badges and avatars, square switch | `--tr-radius-badge: var(--tr-radius-sm)`, `--tr-radius-avatar: var(--tr-radius-sm)`, `--tr-radius-switch: var(--tr-radius-sm)`, `--tr-radius-switch-thumb: 1px`; chips `--tr-radius-chip`, `--tr-radius-toggle`; toasts `--tr-radius-toast: var(--tr-radius-md)`; nav `--tr-radius-nav: var(--tr-radius-sm)` |
| 1px plate + hard 0/2/4/8px projection | `--tr-elevation-1: 0 0 0 1px var(--tr-outline-variant)`, `-2: 0 0 0 1px <rule>, 0 2px 0 0 <proj>`, `-3: 0 0 0 1px var(--tr-outline), 4px 4px 0 0 <proj>`, `-4: 0 0 0 1px var(--tr-on-surface), 8px 8px 0 0 <proj>` (`<proj>` a `light-dark()` translucent ink) |
| Cards as ruled plates | `--tr-card-border-color: <rule>`, `--tr-radius-card: var(--tr-radius-lg)`, `--tr-card-bg: var(--tr-surface)` |
| Fields: surface fill, outline border, focus = all-signal edge (border + 1px outline) | `--tr-field-bg: var(--tr-surface)`, `--tr-field-border-color: var(--tr-outline)`, `--tr-field-border-color-hover: var(--tr-on-surface-variant)`, `--tr-field-border-color-focus: <focus>`, `--tr-field-shadow-focus: 0 0 0 1px <focus>` (an invalid field: the 3px danger edge at rest `--tr-field-shadow-invalid: inset 3px 0 0 var(--tr-danger)`, focused `--tr-field-shadow-focus-invalid`, `--tr-input-shadow-focus-invalid` with the same edge) |
| Card and Dialog headers on the plate, not a band | `--tr-card-header-bg: var(--tr-surface)` (Card, Panel), `--tr-dialog-header-bg: var(--tr-surface)` (Dialog, Drawer) |
| Toast as a plate | `--tr-toast-bg: var(--tr-surface)`, `--tr-toast-border-color: transparent` (the elevation draws the edge) |
| Mono uppercase micro-labels with 0.09em tracking (table headers, badges, KPI labels, nav headings) | `--tr-label-font: var(--tr-font-mono); --tr-label-transform: uppercase; --tr-label-tracking: 0.09em; --tr-label-size: 10.5px`; breadcrumbs are mono but not uppercase: `--tr-crumb-transform: none; --tr-crumb-tracking: normal; --tr-crumb-size: 11.5px` |
| Selected row: signal 11% + 3px signal edge | `--tr-row-selected-bg: color-mix(in oklch, var(--tr-accent) 11%, var(--tr-surface))`, `--tr-row-selected-edge: inset 3px 0 0 <signal>`; checked rows `--tr-row-checked-bg` |
| Active tab: 2px signal underline, ink label | `--tr-tab-indicator-color: <signal>`, `--tr-tab-indicator-height: 2px`, `--tr-tab-selected-color: var(--tr-on-surface)`, `--tr-tabs-rule-color: <rule>`; document tabs `--tr-tab-document-selected-color: var(--tr-on-surface)` |
| Active nav: inverted ink pill / signal underline | `--tr-nav-current-bg: var(--tr-on-surface)`, `--tr-nav-current-color: var(--tr-surface)`; NavLink `--tr-nav-link-current-bg`, `--tr-nav-link-current-shadow: inset 0 -2px 0 <signal>` |
| Focus = signal orange | `--tr-focus-color: light-dark(oklch(.58 .2 38), oklch(.76 .165 52))` |
| Filled button bottom bevel `inset 0 -1px 0 rgb(0 0 0 / .28)` | `--tr-button-filled-shadow: inset 0 -1px 0 oklch(0 0 0 / 0.28)` |
| Press 1px down instead of scale | `--tr-press-transform: translateY(calc(1px * var(--tr-motion-distance)))` |
| Chart: ink axes, mono ticks, square bars | `--tr-chart-axis-color: var(--tr-on-surface)`, `--tr-chart-axis-width: 1`, `--tr-chart-tick-font: var(--tr-font-mono)`, `--tr-chart-bar-radius: 0`, `--tr-chart-grid-color`, `--tr-chart-tick-color` |
| Segmented control: inverted ink selection | `--tr-segment-selected-bg: var(--tr-on-surface)`, `--tr-segment-selected-color: var(--tr-surface)`, `--tr-segment-selected-shadow: none` |
| Chart series in the theme's palette | `--trc-s1..8` (ink, signal, then hues alternating light and dark), `--trc-seq-*` (the ink hue), `--trc-div-*` (ink → neutral → signal), each with `light-dark()`; validate with the dataviz checks (see the comment in `architectural.css`) |
| Menu active item signal edge | `--tr-item-hover-bg`, `--tr-item-active-shadow: inset 2px 0 0 <signal>` (also the active Select / OptionList option and CommandPalette result) |
| Square slider, flat rail | `--tr-slider-thumb-radius: 1px`, `--tr-slider-rail-radius: 0`, `--tr-slider-rail-shadow: none` (`--tr-slider-rail-bg`, `--tr-slider-fill`) |
| Tree selection like the table's | nothing: the Tree selected row falls back to `--tr-row-selected-bg` / `--tr-row-selected-edge` (`--tr-tree-selected-bg` / `-edge` to differ) |

### Tactile (depth you can almost touch)

| Treatment | Set |
| --- | --- |
| Radii 10 / 14 / 20 (+ xl 28, field 12) | tokens `--tr-radius-sm/md/lg`; `--tr-radius-field: 12px`; `--tr-radius-dialog: 26px` (xl), `--tr-radius-menu: 18px`, `--tr-radius-toast: 20px`, `--tr-radius-item: 11px`, `--tr-radius-nav: 13px`, `--tr-radius-checkbox: 7px`, `--tr-radius-kbd: 7px` |
| Every pressable is a pill | `--tr-radius-button: var(--tr-radius-pill)`, `--tr-radius-chip`/`--tr-radius-toggle`/`--tr-radius-badge: var(--tr-radius-pill)`, `--tr-radius-control` + `--tr-radius-control-item: var(--tr-radius-pill)` |
| Tinted 4–5 layer shadows + 1px hairline edge + inner highlight (bevel) | fold them into `--tr-elevation-1..4` (`var(--tr-edge)`-style first layer and `inset 0 1px 0 <highlight>` included) |
| Canvas below raised cards | `--tr-canvas` (page), `--tr-card-bg` (raised surface), `--tr-card-shadow: var(--tr-elevation-1)`, `--tr-card-border-color: transparent` |
| Sunken wells: inputs, segmented and tab tracks, switch track, progress | `--tr-field-shadow: inset 0 1px 2px <tint>, inset 0 0 0 1px <hairline>`, `--tr-field-border-color: transparent`, `--tr-field-shadow-focus: inset 0 0 0 1.5px var(--tr-primary), 0 0 0 4px <primary 18%>`; `--tr-track-shadow` (SegmentedControl, Switch, ProgressBar) |
| Segmented-pill tabs in a sunken track, raised selected tab | `--tr-tabs-track-bg: var(--tr-surface-container)`, `--tr-tabs-track-shadow: <sunken>`, `--tr-tabs-track-radius: var(--tr-radius-pill)`, `--tr-tabs-track-padding: 4px`, `--tr-tabs-rule-color: transparent`, `--tr-radius-tab: var(--tr-radius-pill)`, `--tr-tab-selected-bg: <raised>`, `--tr-tab-selected-shadow: var(--tr-elevation-1)`, `--tr-tab-indicator-color: transparent`, `--tr-tab-selected-color: var(--tr-on-surface)`; document tabs `--tr-tab-document-selected-color: var(--tr-on-surface)` |
| Sliding segmented / tab indicator, switch thumb bead | `--tr-indicator-slide: 1` (the selected pill slides on `--tr-ease-spring`), `--tr-segment-selected-bg/-shadow`, `--tr-tab-hover-bg`; `--tr-switch-thumb-bg/-bg-on/-shadow` |
| Selected row: rounded primary-container band | `--tr-row-selected-bg: color-mix(in oklch, var(--tr-primary-container) 70%, <raised>)`, `--tr-row-selected-edge: none`, `--tr-row-radius: 12px` (the band is painted on the cells), `--tr-row-rule-color: <hairline>` |
| Active nav item raised | `--tr-nav-current-bg: <raised>`, `--tr-nav-current-color: var(--tr-on-surface)`, `--tr-nav-current-shadow: var(--tr-elevation-1)` |
| Glass sidebar and top bar, floating inset | `--tr-chrome-bg: oklch(from var(--tr-surface-raised) l c h / .72)`-style colour, `--tr-chrome-backdrop: blur(18px) saturate(1.4)`, `--tr-chrome-bg-opaque`; floating panels: `--tr-chrome-inset`, `--tr-chrome-radius`, `--tr-chrome-shadow` |
| Filled button: lit gradient + tinted lift | `--tr-button-filled-image: linear-gradient(180deg, oklch(1 0 0 / .12), oklch(0 0 0 / .08))`; per-intent tinted lift via `.tr-btn { --tr-button-filled-shadow: … var(--c) … }` in the scope |
| Tonal and outlined buttons: bevel and lift | `--tr-button-tonal-shadow`, `--tr-button-outlined-shadow` (`inset 0 1px 0 <highlight>, 0 1px 2px <shade>`) |
| Pill tab track hugs its tabs | `--tr-tabs-track-width: max-content` |
| Table scroller inset in its frame (the rounded band clears it) | `--tr-table-inset: 8px` |
| Menu highlight: primary-container with its own text; danger highlight | `--tr-item-hover-bg`, `--tr-item-hover-color: var(--tr-on-primary-container)`, `--tr-item-danger-hover-bg: var(--tr-danger-container)`, `--tr-item-danger-hover-color: var(--tr-on-danger-container)` |
| Toasts: raised plates that spring in | `--tr-toast-bg`, `--tr-toast-border-color: transparent`, `--tr-toast-enter-dur/-ease/-y/-scale` (reduced motion keeps the classic fade by itself) |
| `linear()` press spring (620ms), soft spring (520ms) | `--tr-ease-spring: linear(…)`, `--tr-dur-travel`; press fast, release on the spring: `--tr-press-dur/-ease`, `--tr-release-dur/-ease`; soft spring for dialogs and drawers: `--tr-dialog-enter-dur/-ease/-y/-scale`; pop-in popups: `--tr-popup-enter-*` (reset the long ones under `prefers-reduced-motion`) |
| Fraunces SOFT 100 display | `-fonts.css` with `--axes full`, `--tr-display-axes: 'SOFT' 100, 'WONK' 0` |
| Compact density keeps the material (rows 32px) | the compact block |

### Expressive (a data console with a pulse)

| Treatment | Set |
| --- | --- |
| Radii 8 / 14 / 22 / xl 32 | tokens; `--tr-radius-dialog: 32px`, `--tr-radius-card: var(--tr-radius-lg)` |
| Pill buttons and chips, pill nav and tabs | `--tr-radius-button`, `--tr-radius-chip`, `--tr-radius-toggle`, `--tr-radius-nav`, `--tr-radius-tab: var(--tr-radius-pill)`, track hooks as Tactile but flat (no sunken shadow), `--tr-tab-selected-bg: var(--tr-on-surface)`, `--tr-tab-selected-color: var(--tr-surface)` |
| Plum-tinted elevations; dark adds a top highlight | `--tr-elevation-1..4` with `light-dark()` layers (inset highlight in the dark side) |
| Brand glow on primary moments | `.tr-btn[data-intent='primary'] { --tr-button-filled-shadow: inset 0 1px 0 rgb(255 255 255 / .22), 0 6px 18px -8px color-mix(in oklab, var(--c) 80%, transparent) }` in the scope; nav `--tr-nav-current-shadow: 0 8px 22px -10px <primary 80%>` |
| Primary → sheen gradient on filled buttons | `.tr-btn[data-intent='primary'] { --tr-button-sheen: <sheen> }` in the scope (no `--c`; set it in the scope itself for every intent) |
| Menu highlight text on primary-container, danger highlight | `--tr-item-hover-color: var(--tr-on-primary-container)`, `--tr-item-danger-hover-bg/-color` |
| Focus ring: gap + band + 18px brand glow | override `--tr-focus-ring` (two classic layers + glow), `--tr-focus-color: var(--tr-primary)` |
| Glass top bar, opaque under reduced transparency | `--tr-chrome-bg`, `--tr-chrome-backdrop: blur(20px) saturate(1.7)`, `--tr-chrome-bg-opaque: var(--tr-surface-container)`; the floating pill shape is a gap |
| `linear()` spring with 1.108 overshoot, travel 420ms | `--tr-ease-spring`, `--tr-dur: 220ms`, `--tr-dur-travel: 420ms` |
| Selected row: primary 11% (16% dark) | `--tr-row-selected-bg: color-mix(in oklab, var(--tr-primary) 11%, var(--tr-surface))` (light-dark for 16%), `--tr-row-selected-edge: none` |
| Validated viz palette (viz-1 = brand) | tokens `--trc-s1..4` with `light-dark()` |
| Bigger controls (28/36/44) and rows (52, dense 38) | density blocks |
| Bricolage Grotesque opsz 96 display | `expressive-fonts.css` already bundles it (`--axes opsz`, the worked example): `--tr-font-display: 'Bricolage Grotesque Variable', 'Bricolage Grotesque', …`, `--tr-display-axes: 'opsz' 96`; add Instrument Sans (`@fontsource-variable/instrument-sans`); JetBrains Mono is already the core mono |
| Chart: mono ticks, glowing brand line, fading area, dashed grid | `--tr-chart-tick-font`, `--tr-chart-line-glow`, `--tr-chart-line-width`, `--tr-chart-area-opacity`, `--tr-chart-area-fade`, `--tr-chart-grid-dash` |
| Chart legend: pill toggles with a line swatch | `--tr-chart-legend-radius: var(--tr-radius-pill)`, `--tr-chart-legend-bg/-bg-hover/-color/-weight/-height/-padding/-gap`, `--tr-chart-key-width: 14px`, `--tr-chart-key-height: 6px` |
| KPI hero card | `<StatTile featured>` + `--tr-stat-featured-bg/-image/-color/-shadow/-value-size`; plain tiles `--tr-stat-tile-bg/-border-color/-shadow` |
| Live status dot (glow + pulse) | `.tr-badge { --tr-badge-dot-shadow }`, `.tr-badge[data-status='running'] { --tr-badge-dot-animation }` with the theme's own `@keyframes` |
| User avatar: brand gradient + ring | `.tr-avatar[data-size='lg'] { --tr-avatar-image; --tr-avatar-ring }` |
| Load orchestration (1100ms draw-in, KPI count-up), sheen sweep on hover | `--tr-load-dur: 1100ms`, `--tr-load-ease` (LineChart lines draw in and areas rise, Sparklines draw, a numeric StatTile counts up; its accessible name and the server render carry the final value; off under reduced motion); `--tr-button-sweep`, `--tr-button-sweep-dur` |
| KPI row and page header rise in, 70ms apart | `--tr-rise-dur: 700ms` (a StatTile, each Dashboard widget and the PageHeader parts fade in and rise 14px, eased by `--tr-load-ease`), `--tr-stagger-step: 70ms` (each sibling tile, widget or header part starts that much after the one before; the count-up waits for its tile); off under reduced motion, always ends at rest |
| Inverse toast (dark on light, light on dark) | `--tr-toast-color-scheme: var(--tr-color-scheme-inverse)` flips the toast's `color-scheme`, so every `light-dark()` colour inside it (fill, text, glyph, buttons, focus ring) resolves to the other scheme; `--tr-toast-bg: var(--tr-surface-container)` (next to the page's on-surface, as in the mockup), `--tr-toast-border-color: transparent` |

## Fonts

```sh
node scripts/theme-font.mjs <theme> <fontsource package> [--axes wght|standard|opsz|full|<axis>] [--weights 400,500,600]
```

It `npm pack`s the package into a temp dir (nothing added to package.json, no runtime dependency), refuses anything not OFL-1.1, copies the Latin woff2 into `src/lib/fonts/`, the licence to `src/lib/fonts/LICENSE-<Family>.txt`, and writes a marked `@font-face` block into `src/lib/themes/<theme>-fonts.css` (re-running replaces that family). Check `metadata.json` of the package (`npm view <pkg>` or the printed family) for the axes it ships; every extra axis costs file size, so take only what the theme uses.

| Theme | Fonts (all OFL on fontsource) |
| --- | --- |
| architectural | `@fontsource-variable/archivo --axes standard` (wdth + wght), `@fontsource-variable/geist`, `@fontsource/ibm-plex-mono --weights 400,500,600` (static) |
| tactile | `@fontsource-variable/fraunces --axes full` (SOFT, WONK, opsz, wght), `@fontsource-variable/figtree`, `@fontsource/dm-mono --weights 400,500` (static) |
| expressive | Bricolage Grotesque done (`--axes opsz`); `@fontsource-variable/instrument-sans` (try `--axes standard`); mono = core JetBrains Mono |

The family names are fontsource's (`'Bricolage Grotesque Variable'`); list them first in the stack, then the plain name, then system fallbacks. `tests-ssr/themes.test.mjs` checks every `url()` resolves, every bundled woff2 is used and each family has its licence. `npm run package` ships `dist/src/themes/*.css` and `dist/src/fonts/*`; `npm run check:consumer` must still pass.

## Tests

```sh
# the theme's accessibility and contrast checks over the whole matrix (the sweep runs this in light, dark and compact)
TRUSS_THEME=tactile PW_PORT=5711 npx playwright test axe-matrix token-contrast focus-ring-contrast-285 contrast-tokens themes-288
# narrow the axe matrix to some components
TRUSS_THEME=tactile ONLY=Button,Tabs PW_PORT=5711 npx playwright test axe-matrix
# the same in dark (the harness follows the emulated OS scheme), and at compact density
TRUSS_THEME=tactile TRUSS_SCHEME=dark PW_PORT=5711 npx playwright test axe-matrix token-contrast focus-ring-contrast-285
TRUSS_THEME=tactile TRUSS_DENSITY=compact PW_PORT=5711 npx playwright test axe-matrix
# nested themes (#290): every ordered pair of shipped themes, light and dark, density, media, touch
PW_PORT=5711 npx playwright test themes-nested-290
# compact density
#   (h.trussTheme(name) / h.theme('dark') / data-density on the stage in a spec; the harness exposes __h.trussTheme)
# classic must stay pixel-identical (after touching any component):
PIXEL_DIR=/tmp/px PIXEL_MODE=write   npx playwright test theme-pixels   # on main first
PIXEL_DIR=/tmp/px PIXEL_MODE=compare npx playwright test theme-pixels   # on your branch
# the same for a theme (on <html>) after a change to the shared machinery (tokens.css, the reset, a component):
TRUSS_THEME=tactile PIXEL_DIR=/tmp/px-tactile PIXEL_MODE=write npx playwright test theme-pixels      # before, then PIXEL_MODE=compare after
node --test tests-ssr/themes.test.mjs      # hook registry, theme scoping lint, fonts and licences
```

- `TRUSS_THEME=<name>` sets `data-truss-theme` on the harness `<html>` before every test and restores it after; `h.trussTheme(name | null)` switches inside a spec. Shipped themes load from `src/lib/themes/`; test-only themes from `tests/fixtures/themes/` (the `test` theme there is the phase-1 throwaway).
- `token-contrast.spec.ts` is the browser version of `scripts/check-contrast.mjs`: every text role, type and syntax colour on every surface, on-colour/fill pairs and the placeholder, light and dark, resolved by the browser (so `oklch()` and `light-dark()` work). `focus-ring-contrast-285.spec.ts` checks the ring (3:1) on every surface and on filled buttons. `npm run check:contrast` only reads hex tokens from `tokens.css`; use the browser specs for a theme.
- `tests/axe-known.ts` must not grow: a theme fixes its own contrast, it does not add exceptions.
- CI discovers themes from `src/lib/themes/*.css` (minus `-fonts` and `classic`; the `test` theme while there is none). Nothing to edit when adding a theme. Two tiers (#289):
  - **Per push, the gate** (`ci.yml`, job `themes`, one job per theme; the release needs it): the contrast specs plus `themes-288` (nesting is covered once per push by `themes-nested-290` in the main browser shards, since it already checks every pair of themes), axe on the gate subset in light and dark, a compact pass of axe (`AXE_SUBSET=gate-compact`: the gate subset plus the components with the tightest icon-button groups and rows, in light; once more for classic, in the first theme's job), and the visual snapshots. Compact density shrinks small buttons to 20px, so the compact pass guards WCAG 2.5.8's 24px target size (#292): a group of small icon buttons keeps their centres 24px apart (`gap: max(2px, calc(24px - var(--tr-control-h-sm)))`), and a stacked list of links keeps 24px rows. Skipped when a push changes only docs, markdown, the docs site (`src/routes/(app)`) or browser specs outside the gate; a change to `tests/fixtures.ts`, helpers, the harness, the library or packages, config, the lockfile or a workflow runs it. `scripts/ci-theme-plan.mjs` makes that call; dry-run it with `git diff --name-only main... | node scripts/ci-theme-plan.mjs`.
  - **The full sweep** (`theme-suite.yml`): the whole axe matrix per theme in light, dark and compact, plus the layout-sensitive specs (`LAYOUT_SPECS` in `tests/axe-subsets.ts`) at default and compact density; classic gets dark and compact. It runs weekly (`theme-sweep.yml`, only when main moved since the last successful sweep; a failure opens or comments on a `theme-sweep` issue instead of blocking releases), and in the push workflow for any theme whose stylesheet (`<name>.css` or `<name>-fonts.css`) the push changed (every theme when `src/lib/styles/theme-reset.css` changed).

```sh
# the gate, locally (what CI runs per theme)
TRUSS_THEME=tactile PW_PORT=5711 npx playwright test token-contrast focus-ring-contrast-285 contrast-tokens themes-288 themes-nested-290
TRUSS_THEME=tactile AXE_SUBSET=gate TRUSS_SCHEME=light PW_PORT=5711 npx playwright test axe-matrix
TRUSS_THEME=tactile AXE_SUBSET=gate TRUSS_SCHEME=dark  PW_PORT=5711 npx playwright test axe-matrix
TRUSS_THEME=tactile AXE_SUBSET=gate-compact TRUSS_DENSITY=compact TRUSS_SCHEME=light PW_PORT=5711 npx playwright test axe-matrix
                    AXE_SUBSET=gate-compact TRUSS_DENSITY=compact TRUSS_SCHEME=light PW_PORT=5711 npx playwright test axe-matrix   # classic
# the layout-sensitive specs under a theme
TRUSS_THEME=tactile PW_PORT=5711 npx playwright test $(node --experimental-strip-types --no-warnings -p "require('./tests/axe-subsets.ts').LAYOUT_SPECS.join(' ')")
```

### Visual snapshots

`tests/theme-snapshots.spec.ts` screenshots ~25 representative components per theme, each in a state that shows its theme styling (an explicit combination where the first all-pairs one shows little; interactive surfaces open: the Menu in its popover with an item highlighted, the Select list, the Tooltip; overlays with their autofocus dropped, so no focus tooltip races the capture; open surfaces are clipped to themselves plus a 40px margin), in light and dark, and compares them with `toHaveScreenshot` against `tests/__screenshots__/theme-snapshots.spec.ts/<theme>/<Component>-<scheme>.png` (tolerance: Playwright's per-pixel threshold 0.2 and at most 60 differing pixels, above the rasterisation noise and far below any real change). The baselines come from CI's Ubuntu renderer only, because WSL and macOS anti-alias text differently: locally the spec skips unless `TRUSS_SNAPSHOTS=1`, and a missing baseline skips with a message instead of failing.

To create or refresh them (after a deliberate visual change, a Playwright/Chromium upgrade, or a new theme):

```sh
gh workflow run theme-snapshots.yml --ref "$(git branch --show-current)"   # or Actions → Theme snapshots → Run workflow (optional: themes)
gh run watch                                                               # it writes the baselines, then re-runs against them to prove they are stable
scripts/theme-snapshots.sh                                                 # downloads that run's artifacts into tests/__screenshots__/…
git add tests/__screenshots__ && git commit -m "test(themes): regenerate theme snapshots"
```

The workflow only uploads artifacts; it does not push. A commit pushed with the workflow token would not trigger CI on itself, would bypass review, and would race the release job on main; downloading and committing keeps a person looking at the images.
- Done when, for your theme: the axe matrix and contrast specs pass in light and dark; default and compact density both work; reduced motion, reduced transparency and forced colours are handled (themes-288 shows how to assert each).

## Gaps (component changes for phase 2)

Not expressible with phase-1 hooks; each needs a (small) component change: add the hook read with the classic fallback, register it in `scripts/theme-hooks.mjs`, prove classic pixels with `theme-pixels`.

- ~~**Rounded selection band** (Tactile)~~: done, DataTable paints row states on the cells; `--tr-row-radius`, `--tr-row-rule-color`.
- ~~Edge bar on the active menu item / command result~~: done, `--tr-item-active-shadow`.
- ~~Press as translate, press and release timing~~: done, `--tr-press-transform` (Architectural) and `--tr-press-dur/-ease`, `--tr-release-dur/-ease` (Tactile).
- ~~**Segmented sliding indicator** (Tactile)~~: done, a measured indicator in Tabs (line variant) and SegmentedControl; `--tr-indicator-slide`.
- ~~**Floating, inset chrome**~~: done, `--tr-chrome-inset`, `--tr-chrome-radius`, `--tr-chrome-shadow` on Navbar and Sidebar (a pill top bar is `--tr-chrome-radius: var(--tr-radius-pill)`).
- ~~**Soft spring for dialogs and drawers**, dialog/menu enter animations~~: done, `--tr-dialog-enter-*` (Dialog, Drawer) and `--tr-popup-enter-*` (Popover); toasts enter with a CSS animation, `--tr-toast-enter-*` (#291).
- ~~**Per-intent filled-button gradients**~~: done, `--tr-button-sheen` (a colour, per intent on `.tr-btn[data-intent=…]` or for all in the scope) (#291).
- ~~Field focus border, invalid edge at rest, Card / Dialog header fill, Menu highlight text and danger fill, toast fill, tonal / outlined depth, tab track width, DataTable inset, load orchestration, hover sweep~~: done (#291), see the tables above. The Navbar no longer sets the display font on its contents (only the brand uses it).
- ~~**Expressive inverse toast**~~: done (#294), `--tr-toast-color-scheme` sets the toast's `color-scheme`; `var(--tr-color-scheme-inverse)` (a base token: `dark` in light mode, `light` in dark mode) draws it inverse. Only colours written with `light-dark()` follow `color-scheme`: a theme that writes every colour role that way (all three shipped themes) flips completely, but classic's hex palette, which is chosen by the `data-theme` / `prefers-color-scheme` selectors on `<html>`, and `--tr-shadow-color` do not, so in classic or a hex-palette theme only the UA colours (scrollbars, native controls) would flip. Forced colours ignore the hook (the toast keeps the page's scheme); `prefers-contrast` values written with `light-dark()` flip with the rest.
- ~~**Staggered entry** (Expressive KPI row and page-header rise)~~: done (#294), `--tr-rise-dur` and `--tr-stagger-step` on StatTile, Dashboard widgets and PageHeader parts; off in classic and under reduced motion. A Dashboard cell carries `data-tr-rise`, so a StatTile or PageHeader inside it rises with the widget instead of a second time. Tactile's mockup staggers only its demo toasts, which real toasts never need (each enters when it is pushed).
- ~~**Chart legend pill buttons**, ink axes, square bars~~: done, `--tr-chart-legend-*`, `--tr-chart-key-width/-height`, `--tr-chart-axis-color/-width`, `--tr-chart-bar-radius` (#291).
- **Checkbox check-mark spring**: a component internal (the switch thumb has `--tr-switch-thumb-*`; Badge dot glow/pulse and Avatar gradient/ring are hooks).
- ~~Slider rail, Tree selected row~~: done, `--tr-slider-rail-*`, `--tr-slider-fill`, `--tr-slider-thumb-radius`, `--tr-tree-selected-*` (the Slider rail keeps its own shadow hook rather than `--tr-track-shadow`, whose classic default differs).
- ~~**Nested different themes**~~: done (#290), every theme element resets the hooks and base tokens to classic (`theme-reset.css`), and descendant rules use `@scope`; see [Nested themes](#nested-themes).
