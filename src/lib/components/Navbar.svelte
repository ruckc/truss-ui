<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import Drawer from './Drawer.svelte';

	let {
		start,
		center,
		end,
		sticky = true,
		variant = 'solid',
		elevated = true,
		collapseBelow,
		menu,
		menuAlign = 'center',
		contained = false,
		menuLabel = 'Menu',
		class: klass,
		...rest
	}: {
		start?: Snippet;
		center?: Snippet;
		end?: Snippet;
		sticky?: boolean;
		/** `translucent` blends the surface with the content scrolling beneath it (blurred where supported; solid under reduced transparency). */
		variant?: 'solid' | 'translucent';
		/** Drop the shadow and keep only the bottom border. */
		elevated?: boolean;
		/** Viewport width (px, or any CSS length such as `48rem`) at or below which `menu` moves into a drawer behind a menu button. */
		collapseBelow?: string | number;
		/** Primary navigation (usually a `<NavList>`). Shown in the centre region (or at the end, see `menuAlign`) when wide, in a drawer when collapsed. */
		menu?: Snippet;
		/** Where `menu` sits when the bar is wide: the centre region, or at the trailing edge just before the `end` content. */
		menuAlign?: 'center' | 'end';
		/** Align the content to the `Container` max-width and gutters while the background stays full-bleed. `true` is `lg`; sizes match `Container`. */
		contained?: boolean | 'sm' | 'md' | 'lg';
		/** Accessible name of the menu button and the drawer title. */
		menuLabel?: string;
		class?: string;
	} & Omit<HTMLAttributes<HTMLElement>, 'children' | 'class'> = $props();

	const uid = $props.id();
	let collapsed = $state(false);
	let open = $state(false);
	let trigger = $state<HTMLElement>();

	$effect(() => {
		if (collapseBelow == null || !menu) { collapsed = false; return; }
		const mq = matchMedia(`(max-width: ${typeof collapseBelow === 'number' ? `${collapseBelow}px` : collapseBelow})`);
		const sync = () => { collapsed = mq.matches; if (!collapsed) open = false; };
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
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

<header {...rest} class={['nb', klass]} data-sticky={sticky} data-variant={variant} data-elevated={elevated} data-contained={contained === true ? 'lg' : contained || undefined}>
	<div class="s">{#if start}{@render start()}{/if}</div>
	<div class="c">{#if menu && !collapsed && menuAlign !== 'end'}{@render menu()}{/if}{#if center}{@render center()}{/if}</div>
	<div class="e">
		{#if menu && !collapsed && menuAlign === 'end'}{@render menu()}{/if}
		{#if end}{@render end()}{/if}
		{#if menu && collapsed}
			<span class="mb" bind:this={trigger}>
				<Button variant="minimal" intent="neutral" icon="menu" aria-label={menuLabel} aria-expanded={open} aria-controls="{uid}-menu" onclick={() => (open = !open)} />
			</span>
		{/if}
	</div>
</header>

{#if menu && collapsed}
	<Drawer bind:open title={menuLabel} position="right" size="sm" onclose={() => trigger?.querySelector('button')?.focus()}>
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div id="{uid}-menu" class="drawer-menu" onclick={onMenuClick}>{@render menu()}</div>
	</Drawer>
{/if}

<style>
	.nb { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px; height: var(--tr-navbar-h, 48px); padding: 0 12px; background: var(--tr-surface-container-low); border-bottom: 1px solid var(--tr-outline-variant); box-shadow: var(--tr-elevation-1); z-index: 20; font-family: var(--tr-font-display, var(--tr-font-sans)); letter-spacing: var(--tr-display-tracking, normal); text-transform: var(--tr-display-transform, none); }
	.nb[data-contained] { --_w: var(--tr-container-max); padding-inline: max(var(--tr-gutter), calc((100% - var(--_w)) / 2 + var(--tr-gutter))); }
	.nb[data-contained='sm'] { --_w: 40rem; }
	.nb[data-contained='md'] { --_w: 56rem; }
	.nb[data-sticky='true'] { position: sticky; top: 0; }
	.nb[data-elevated='false'] { box-shadow: none; }
	/* Without backdrop-filter the surface stays nearly opaque so content beneath cannot hurt legibility. */
	.nb[data-variant='translucent'] { background: color-mix(in srgb, var(--tr-surface-container-low) 94%, transparent); }
	@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
		.nb[data-variant='translucent'] { background: color-mix(in srgb, var(--tr-surface-container-low) 72%, transparent); -webkit-backdrop-filter: saturate(1.4) blur(12px); backdrop-filter: saturate(1.4) blur(12px); }
	}
	@media (prefers-reduced-transparency: reduce) {
		.nb[data-variant='translucent'] { background: var(--tr-surface-container-low); -webkit-backdrop-filter: none; backdrop-filter: none; }
	}
	.s, .c, .e { display: flex; align-items: center; gap: 8px; min-width: 0; }
	.e { justify-content: flex-end; }
	.mb { display: inline-flex; }
	.drawer-menu :global(ul) { flex-direction: column; align-items: stretch; }
	.drawer-menu :global(a) { display: flex; }
</style>
