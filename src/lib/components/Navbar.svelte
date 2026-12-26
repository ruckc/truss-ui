<script lang="ts">
	import GeneratedStyle from './GeneratedStyle.svelte';
	import { untrack, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import { cssvars } from '../cssvars.js';
	import { narrowBreakpoint } from '../breakpoints.js';

	let {
		brand,
		brandHref,
		lead,
		start,
		center,
		end,
		sticky = true,
		variant = 'solid',
		elevated = true,
		collapseBelow,
		menuHiddenBelow,
		menu,
		menuAlign = 'center',
		contained = false,
		menuLabel = 'Menu',
		menuPosition = 'right',
		menuFooter,
		startAttrs,
		centerAttrs,
		endAttrs,
		class: klass,
		...rest
	}: {
		/**
		 * Identity (logo, product name) at the very start, before `start`, in the display font. With `brandHref` it is wrapped in a home link. When the bar is too narrow
		 * for everything (a phone with a `center` search), the brand gives way first: a logo (`svg`, `img`, `picture`) and any control (a button, a link, an element with a
		 * `role`, a truss component, an element wrapping a logo) keep their size, and other elements, such as a name in a `<span>` or `<strong>`, truncate with an ellipsis; when
		 * even that is not enough they are hidden (still read out). A brand with a control or a badge in it is not clipped, so focus rings and badges show in full. A bare-text
		 * name (`{#snippet brand()}Acme{/snippet}`) is clipped, without an ellipsis, by the brand itself when the brand holds no control or badge; wrap it in an element for an
		 * ellipsis, and always when the brand also holds a control.
		 */
		brand?: Snippet;
		/** Renders the brand inside `<a href>` (a home link). Ignored without `brand`. */
		brandHref?: string;
		start?: Snippet;
		/** @internal Content before everything else in the start region, before the menu button and the brand (AppShell's navigation toggle). */
		lead?: Snippet;
		center?: Snippet;
		/**
		 * Actions at the end. While there is room the start and end regions are equally wide, so `center` is centred; when there is not, the end keeps its content's
		 * width and the brand gives way. When even that does not fit (a phone with a `center` search and a search field or a long user name here), the end shrinks
		 * to the room that is left: content that can shrink (a field, an input, an element with `min-width: 0` and `text-overflow: ellipsis`) does.
		 */
		end?: Snippet;
		sticky?: boolean;
		/** `translucent` blends the surface with the content scrolling beneath it (blurred where supported; solid under reduced transparency). */
		variant?: 'solid' | 'translucent';
		/** Drop the shadow and keep only the bottom border. */
		elevated?: boolean;
		/** Viewport width (px, or any CSS length such as `48rem`) at or below which `menu` moves into a drawer behind a menu button. */
		collapseBelow?: string | number;
		/**
		 * Viewport width (px, or any CSS length) at or below which the `menu` region and the menu button are hidden entirely (no drawer), for pages that move
		 * primary navigation to a `BottomNav`: phones keep only the brand, `start`, `center` and `end`. Pure CSS (a generated media rule), so the server render
		 * matches the first paint with no layout shift. `true` means the app-wide narrow breakpoint (`NARROW_BREAKPOINT`, 640, unless `configureBreakpoints` changed it), the same default as `BottomNav`'s `showBelow`.
		 */
		menuHiddenBelow?: boolean | string | number;
		/** Primary navigation (usually a `<NavList>`). Shown in the centre region (or at the end, see `menuAlign`) when wide, in a drawer when collapsed. */
		menu?: Snippet;
		/** Where `menu` sits when the bar is wide: the centre region, or at the trailing edge just before the `end` content. */
		menuAlign?: 'center' | 'end';
		/** Align the content to the `Container` max-width and gutters while the background stays full-bleed. `true` is `lg`; sizes match `Container`. */
		contained?: boolean | 'sm' | 'md' | 'lg';
		/** Accessible name of the menu button and the drawer title. */
		menuLabel?: string;
		/**
		 * Which side the collapsed menu's drawer opens from, and where the menu button sits. `right` (default): the drawer opens at the trailing side and the button is in the end region.
		 * `left`: the drawer opens from the start side and the button sits at the start of the bar, before the brand (the usual hamburger layout). In a right-to-left page `left`
		 * means the start side, so the drawer and button mirror to the right. Close-on-navigate, focus return to the button and its `aria-expanded`/`aria-controls` are the same either way.
		 */
		menuPosition?: 'left' | 'right';
		/** Shown at the bottom of the collapsed menu's drawer (account or theme controls on phones). */
		menuFooter?: Snippet;
		/** Extra attributes for the start, centre and end region wrappers (e.g. `data-testid`). Attributes on the component itself go to the `<header>`. */
		startAttrs?: HTMLAttributes<HTMLElement>;
		centerAttrs?: HTMLAttributes<HTMLElement>;
		endAttrs?: HTMLAttributes<HTMLElement>;
		class?: string;
	} & Omit<HTMLAttributes<HTMLElement>, 'children' | 'class'> = $props();

	const uid = $props.id();
	/** The width of an element's content as laid out, overflow included. */
	/** The brand's parts that keep their size (a logo, a control, a truss component, an element wrapping a logo); the same list is in the CSS below. */
	const FIXED = 'svg, img, picture, button, a, input, select, [role], [class*="tr-"], :has(svg, img, picture)';
	/** A brand that holds no control and no badge, which the brand itself clips (so a bare-text name cannot run under the centre); the same selector is in the CSS. */
	const CLIPS = ':not(:has(button, a, input, select, textarea, [tabindex], [role]:not(svg, img), .tr-badge, > [class*="tr-"]:not(svg, img, picture, .tr-icon)))';
	const natural = (el: HTMLElement) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width; };
	// `mqHit`: the viewport is at or below `collapseBelow`. `crowded`: the bar is wider than the space it has, so the nav yields to the drawer even above the breakpoint (#297).
	let mqHit = $state(false);
	let crowded = $state(false);
	/** The end region's content and the centre do not fit beside the brand's mark at their natural widths: see the `tight` effect. */
	let tight = $state(false);
	/** In tight mode, the width a brand with a bare-text name keeps (its fixed parts), as a CSS length; `undefined` when the brand has no bare text. */
	let brandFixed = $state<string>();
	const collapsed = $derived(mqHit || crowded);
	let bar = $state<HTMLElement>();
	let regS = $state<HTMLElement>();
	let regC = $state<HTMLElement>();
	let regE = $state<HTMLElement>();
	let open = $state(false);
	let trigger = $state<HTMLElement>();
	// The drawer's physical side: `left` is the start side, so it flips in a right-to-left page (read when the menu opens).
	let rtl = $state(false);
	const side = $derived(menuPosition === 'left' ? (rtl ? 'right' : 'left') : 'right');
	// The Drawer is fetched the first time the menu opens collapsed, so a bar that never collapses (or is never opened) ships none of it.
	let Drawer = $state<(typeof import('./Drawer.svelte'))['default']>();

	const collapsible = $derived(collapseBelow != null && !!menu);
	const width = $derived(typeof collapseBelow === 'number' ? `${collapseBelow}px` : String(collapseBelow ?? ''));
	// The server cannot know the viewport, so it renders both the menu button and the links and a generated media rule shows one.
	// Anything that could end the rule early is stripped from the length (it is also what `matchMedia` receives below).
	const clean = (v: string) => v.replace(/[^\w.%()+*/ -]/g, '');
	const hides = $derived(!!menuHiddenBelow && !!menu);
	const hideAt = $derived(menuHiddenBelow === true ? narrowBreakpoint() : menuHiddenBelow);
	const rule = $derived.by(() => {
		const h = `header[data-nb="${uid}"]`;
		let css = '';
		if (collapsible) { const w = clean(width); css += `${h} .tr-nb-mb{display:none}@media (max-width:${w}){${h} .tr-nb-mb{display:inline-flex}${h} .tr-nb-xm{display:none}}`; }
		// last, so it wins over the collapse rule: no menu and no menu button at all
		if (hides) { const w = clean(typeof hideAt === 'number' ? `${hideAt}px` : String(hideAt)); css += `@media (max-width:${w}){${h} .tr-nb-xm,${h} .tr-nb-mb{display:none}}`; }
		return css;
	});

	$effect(() => { if (!collapsed) open = false; });
	$effect(() => {
		if (!collapsible) { mqHit = false; return; }
		const mq = matchMedia(`(max-width: ${width})`);
		const sync = () => (mqHit = mq.matches);
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});
	// The nav yields before it runs into the actions: the width the bar needs (the start and end columns are equal, so twice the wider one, plus the centre,
	// gaps and padding) is measured while the nav is shown and remembered, so the nav comes back once there is room for it again.
	$effect(() => {
		if (!collapsible || !bar || !regS || !regC || !regE) { crowded = false; return; }
		const [b, s, c, e] = [bar, regS, regC, regE];
		let need = 0;
		const measure = () => {
			if (mqHit) return;
			const cs = getComputedStyle(b);
			const room = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
			if (!crowded) need = 2 * Math.max(natural(s), natural(e)) + natural(c) + 2 * (parseFloat(cs.columnGap) || 0);
			crowded = need > room + 0.5;
		};
		const ro = new ResizeObserver(measure);
		for (const el of [b, s, c, e]) ro.observe(el);
		untrack(measure);
		return () => ro.disconnect();
	});
	// Tight (#416 follow-up): by default the end column never shrinks below its content (so the brand gives way first, in pure CSS). When the end and the
	// centre at their natural widths leave less than the brand's fixed part (its mark and controls), the bar switches to a layout where the brand keeps only
	// that, the centre keeps its width and the end takes what is left (a field or a truncating name in it shrinks). The natural widths are always measured in
	// the normal layout (tight mode is lifted for the measurement, within the same task, so nothing is painted), and again whenever the regions' content
	// changes (a sign-out swapping a long name for a small button, a route dropping `center`), so the bar leaves tight mode as soon as everything fits again.
	// The result depends only on the content and the room, not on the current mode, so it cannot oscillate.
	$effect(() => {
		if (!bar || !regS || !regC || !regE) { tight = false; brandFixed = undefined; return; }
		const [b, s, c, e] = [bar, regS, regC, regE];
		const measure = () => {
			const was = b.getAttribute('data-tight');
			if (was !== null) b.removeAttribute('data-tight');
			const cs = getComputedStyle(b);
			const room = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
			const br = s.querySelector<HTMLElement>(':scope .brand');
			let yielding = 0;
			let bf: string | undefined;
			if (br) {
				// the brand's parts that give way: what is left of the start region is its fixed part
				for (const el of br.querySelectorAll<HTMLElement>(`:scope > :not(${FIXED})`)) yielding += el.scrollWidth;
				let bare = 0;
				for (const n of br.childNodes) if (n.nodeType === 3 && n.textContent!.trim()) { const r = document.createRange(); r.selectNodeContents(n); bare += r.getBoundingClientRect().width; }
				yielding += bare;
				// a bare-text name cannot be hidden on its own: the brand (which clips it, see the CSS) is narrowed to its fixed parts instead
				if (bare && br.matches(CLIPS)) {
					const fixed = [...br.querySelectorAll<HTMLElement>(`:scope > :is(${FIXED})`)];
					const gap = parseFloat(getComputedStyle(br).columnGap) || 0;
					bf = `${Math.ceil(fixed.reduce((t, el) => t + el.getBoundingClientRect().width, 0) + gap * Math.max(0, fixed.length - 1))}px`;
				}
			}
			const need = Math.max(0, natural(s) - yielding) + natural(c) + natural(e) + 2 * (parseFloat(cs.columnGap) || 0);
			if (was !== null) b.setAttribute('data-tight', was);
			brandFixed = bf;
			tight = need > room + 0.5;
		};
		const ro = new ResizeObserver(measure);
		for (const el of [b, s, c, e]) ro.observe(el);
		// content swapped inside a region does not always resize it (in tight mode the end column is as wide as the room, whatever it holds)
		const mo = new MutationObserver(measure);
		for (const el of [s, c, e]) mo.observe(el, { childList: true, subtree: true, characterData: true });
		untrack(measure);
		return () => { ro.disconnect(); mo.disconnect(); };
	});
	$effect(() => { if (open && trigger) rtl = getComputedStyle(trigger).direction === 'rtl'; });
	$effect(() => {
		if (open && collapsed && !Drawer) import('./Drawer.svelte').then((m) => (Drawer = m.default));
	});

	// Close once the visitor navigates: after a plain click on a link inside the drawer (so the router sees the click first) or a history change.
	function onMenuClick(e: MouseEvent) {
		const a = (e.target as Element).closest?.('a[href]');
		if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		setTimeout(() => (open = false), 0);
	}
	$effect(() => {
		if (!open) return;
		const close = () => (open = false);
		addEventListener('popstate', close);
		addEventListener('hashchange', close);
		return () => { removeEventListener('popstate', close); removeEventListener('hashchange', close); };
	});
</script>

{#snippet menuBtn()}
	<span class="tr-nb-mb" bind:this={trigger}>
		<Button variant="minimal" intent="neutral" icon="menu" aria-label={menuLabel} aria-expanded={open} aria-controls="{uid}-menu" onclick={() => (open = !open)} />
	</span>
{/snippet}

{#snippet links()}
	{#if collapsible || hides}<div class="tr-nb-xm">{@render menu!()}</div>{:else}{@render menu!()}{/if}
{/snippet}

{#if collapsible || hides}<GeneratedStyle css={rule} />{/if}
<header {...rest} bind:this={bar} class={['nb', klass]} data-nb={collapsible || hides ? uid : undefined} data-crowded={crowded || undefined} data-tight={tight || undefined} {@attach cssvars(() => ({ '--tr-nb-bf': brandFixed }))} data-sticky={sticky} data-variant={variant} data-elevated={elevated} data-contained={contained === true ? 'lg' : contained || undefined}>
	<div {...startAttrs} bind:this={regS} class="s">
		{#if lead}{@render lead()}{/if}
		{#if collapsible && menuPosition === 'left'}{@render menuBtn()}{/if}
		{#if brand}{#if brandHref}<a class="brand" href={brandHref}>{@render brand()}</a>{:else}<span class="brand">{@render brand()}</span>{/if}{/if}
		{#if start}{@render start()}{/if}
	</div>
	<div {...centerAttrs} bind:this={regC} class="c">{#if menu && !collapsed && menuAlign !== 'end'}{@render links()}{/if}{#if center}{@render center()}{/if}</div>
	<div {...endAttrs} bind:this={regE} class="e">
		{#if menu && !collapsed && menuAlign === 'end'}{@render links()}{/if}
		{#if end}{@render end()}{/if}
		{#if collapsible && menuPosition !== 'left'}{@render menuBtn()}{/if}
	</div>
</header>

{#if collapsible && collapsed && Drawer}
	<Drawer bind:open title={menuLabel} position={side} size="sm" footer={menuFooter} onclose={() => trigger?.querySelector('button')?.focus()}>
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div id="{uid}-menu" class="drawer-menu" onclick={onMenuClick}>{@render menu!()}</div>
	</Drawer>
{/if}

<style>
	/* the start and end columns are equal while there is room, so the centre is centred; when there is not, the end keeps its content's width and
	   the start (the brand) gives way, truncating rather than running under the centre (#416). Pure CSS, so the server render is the final layout. */
	.nb { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(max-content, 1fr); align-items: center; gap: 12px; height: var(--tr-navbar-h, 48px); padding: 0 12px; background: var(--tr-chrome-bg, var(--tr-surface-container-low)); -webkit-backdrop-filter: var(--tr-chrome-backdrop, none); backdrop-filter: var(--tr-chrome-backdrop, none); border-bottom: 1px solid var(--tr-chrome-border-color, var(--tr-outline-variant)); box-shadow: var(--tr-chrome-shadow, var(--tr-elevation-1)); z-index: 20; margin: var(--tr-chrome-inset, 0px) var(--tr-chrome-inset, 0px) 0; border-radius: var(--tr-chrome-radius, 0); }
	.nb[data-contained] { --_w: var(--tr-container-max); padding-inline: max(var(--tr-gutter), calc((100% - var(--_w)) / 2 + var(--tr-gutter))); }
	.nb[data-contained='sm'] { --_w: 40rem; }
	.nb[data-contained='md'] { --_w: 56rem; }
	.nb[data-sticky='true'] { position: sticky; top: var(--tr-chrome-inset, 0px); }
	.nb[data-elevated='false'] { box-shadow: none; }
	/* Without backdrop-filter the surface stays nearly opaque so content beneath cannot hurt legibility. */
	.nb[data-variant='translucent'] { background: color-mix(in srgb, var(--tr-surface-container-low) 94%, transparent); }
	@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
		.nb[data-variant='translucent'] { background: color-mix(in srgb, var(--tr-surface-container-low) 72%, transparent); -webkit-backdrop-filter: saturate(1.4) blur(12px); backdrop-filter: saturate(1.4) blur(12px); }
	}
	/* a glass theme (--tr-chrome-bg translucent + --tr-chrome-backdrop) falls back to its opaque fill without backdrop-filter or under reduced transparency */
	@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
		.nb { background: var(--tr-chrome-bg-opaque, var(--tr-surface-container-low)); }
	}
	@media (prefers-reduced-transparency: reduce) {
		.nb { background: var(--tr-chrome-bg-opaque, var(--tr-surface-container-low)); -webkit-backdrop-filter: none; backdrop-filter: none; }
		.nb[data-variant='translucent'] { background: var(--tr-surface-container-low); -webkit-backdrop-filter: none; backdrop-filter: none; }
	}
	.s, .c, .e { display: flex; align-items: center; gap: 8px; min-width: 0; }
	.e { justify-content: flex-end; }
	.brand { display: inline-flex; align-items: center; gap: 8px; flex: 0 1 auto; min-width: 0; color: var(--tr-on-surface); font-family: var(--tr-font-display, var(--tr-font-sans)); font-size: var(--tr-text-lg); font-weight: 700; letter-spacing: var(--tr-display-tracking, normal); text-transform: var(--tr-display-transform, none); text-decoration: none; white-space: nowrap; }
	/* the mark and any control keep their size while a name beside it truncates: only the name is clipped, so focus rings and badges are not
	   (the selectors are repeated as FIXED and CLIPS in the script) */
	.brand > :global(:is(svg, img, picture, button, a, input, select, [role], [class*='tr-'], :has(svg, img, picture))) { flex: none; }
	.brand > :global(:where(:not(svg, img, picture, button, a, input, select, [role], [class*='tr-'], :has(svg, img, picture)))) { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
	/* a bare-text name is an anonymous box no selector reaches: a brand with no control and no badge in it clips its own content, so the name cannot run under
	   the centre (before hydration too). The clip margin keeps a logo's outline or shadow; in tight mode the brand is narrowed to its fixed parts (see
	   `brandFixed`) and the margin dropped, so no sliver of the name shows. */
	.brand:global(:not(:has(button, a, input, select, textarea, [tabindex], [role]:not(svg, img), .tr-badge, > [class*='tr-']:not(svg, img, picture, .tr-icon)))) { overflow: clip; overflow-clip-margin: 4px; }
	/* tight: the brand keeps only its fixed part (the name is hidden but still read out), the centre its width, and the end takes what is left;
	   a field in the end may then shrink below its natural width */
	.nb[data-tight] { grid-template-columns: max-content auto minmax(0, 1fr); }
	.nb[data-tight] .brand { max-width: var(--tr-nb-bf, none); overflow-clip-margin: 0px; }
	.nb[data-tight] .brand > :global(:not(svg, img, picture, button, a, input, select, [role], [class*='tr-'], :has(svg, img, picture))) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	.e > :global(:is(.tr-field, input)) { min-width: 0; }
	a.brand:hover { color: var(--tr-primary-text, var(--tr-primary)); }
	a.brand:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); border-radius: var(--tr-radius-sm); }
	.tr-nb-xm { display: contents; }
	.tr-nb-mb { display: inline-flex; }
	.nb[data-crowded] .tr-nb-mb { display: inline-flex; }
	.drawer-menu :global(ul) { flex-direction: column; align-items: stretch; }
	.drawer-menu :global(a) { display: flex; }
</style>
