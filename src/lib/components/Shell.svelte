<script lang="ts">
	import type { Snippet } from 'svelte';
	import Drawer from './Drawer.svelte';
	import SkipLink from './SkipLink.svelte';

	export type ShellApi = {
		/** Narrow viewport: the sidebar lives in a drawer. */
		narrow: boolean;
		toggleSidebar: () => void;
		theme: 'system' | 'light' | 'dark';
		toggleTheme: () => void;
	};

	let {
		header,
		sidebar,
		aside,
		footer,
		children,
		sidebarCollapsed = $bindable(false),
		sidebarOpen = $bindable(false),
		asideOpen = $bindable(true),
		asideWidth = $bindable(320),
		theme = $bindable('system'),
		density,
		breakpoint = 840,
		navLabel = 'Navigation',
		asideLabel = 'Details'
	}: {
		/** Top bar; usually a `<Navbar>`. */
		header?: Snippet<[api: ShellApi]>;
		/** Left navigation; usually a `<Sidebar bind:collapsed>`. On narrow screens it renders in a drawer. */
		sidebar?: Snippet<[api: ShellApi & { collapsed: boolean }]>;
		/** Right inspector panel. Resizable by its left edge. */
		aside?: Snippet<[api: ShellApi]>;
		/** Status bar. */
		footer?: Snippet<[api: ShellApi]>;
		children: Snippet;
		sidebarCollapsed?: boolean;
		/** Drawer state on narrow screens. */
		sidebarOpen?: boolean;
		asideOpen?: boolean;
		/** px */
		asideWidth?: number;
		/** 'system' follows the OS; otherwise forces data-theme on <html>. */
		theme?: 'system' | 'light' | 'dark';
		/** Global density: sets `data-density` on <html>. Leave unset to keep the default (or your own attribute). */
		density?: 'compact' | 'default' | 'comfortable';
		/** px below which the sidebar becomes a drawer. */
		breakpoint?: number;
		navLabel?: string;
		asideLabel?: string;
	} = $props();

	let narrow = $state(false);
	$effect(() => {
		const mq = matchMedia(`(max-width: ${breakpoint}px)`);
		const sync = () => { narrow = mq.matches; if (narrow) asideOpen = false; else sidebarOpen = false; };
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});
	$effect(() => {
		const el = document.documentElement;
		if (theme === 'system') delete el.dataset.theme;
		else el.dataset.theme = theme;
	});

	$effect(() => {
		if (!density) return;
		const el = document.documentElement;
		const prev = el.dataset.density;
		el.dataset.density = density;
		return () => { if (prev === undefined) delete el.dataset.density; else el.dataset.density = prev; };
	});

	const toggleSidebar = () => (narrow ? (sidebarOpen = !sidebarOpen) : (sidebarCollapsed = !sidebarCollapsed));
	const toggleTheme = () => {
		const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
		theme = dark ? 'light' : 'dark';
	};
	const api = $derived<ShellApi>({ narrow, toggleSidebar, theme, toggleTheme });

	let resizing = $state(false);
	function startResize(e: PointerEvent) {
		const el = e.currentTarget as HTMLElement;
		el.setPointerCapture(e.pointerId);
		resizing = true;
		const x0 = e.clientX, w0 = asideWidth;
		const move = (ev: PointerEvent) => (asideWidth = Math.round(Math.min(720, Math.max(240, w0 - (ev.clientX - x0)))));
		const up = () => { resizing = false; el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); };
		el.addEventListener('pointermove', move);
		el.addEventListener('pointerup', up);
	}
	function resizeKey(e: KeyboardEvent) {
		const d = e.key === 'ArrowLeft' ? 16 : e.key === 'ArrowRight' ? -16 : 0;
		if (!d) return;
		e.preventDefault();
		asideWidth = Math.min(720, Math.max(240, asideWidth + d));
	}
	const hasAside = $derived(!!aside && asideOpen && !narrow);
</script>

<div class="shell" data-narrow={narrow} data-resizing={resizing} style:--aside-w="{asideWidth}px">
	<SkipLink href="#tr-main" />

	{#if header}<div class="hd">{@render header(api)}</div>{/if}

	{#if sidebar && !narrow}
		<div class="sb" role="presentation">{@render sidebar({ ...api, collapsed: sidebarCollapsed })}</div>
	{/if}

	<main id="tr-main" tabindex="-1">{@render children()}</main>

	{#if aside && asideOpen}
		{#if narrow}
			<Drawer open={true} title={asideLabel} position="bottom" onclose={() => (asideOpen = false)}>{@render aside(api)}</Drawer>
		{:else}
			<aside class="as" aria-label={asideLabel}>
				<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
				<div class="grip" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize {asideLabel.toLowerCase()} panel" aria-valuenow={asideWidth} aria-valuemin={240} aria-valuemax={720} onpointerdown={startResize} onkeydown={resizeKey}></div>
				<div class="as-body">{@render aside(api)}</div>
			</aside>
		{/if}
	{/if}

	{#if footer}<footer class="ft">{@render footer(api)}</footer>{/if}
</div>

{#if sidebar && narrow}
	<Drawer bind:open={sidebarOpen} title={navLabel} position="left" size="sm">{@render sidebar({ ...api, collapsed: false })}</Drawer>
{/if}

<style>
	.shell {
		display: grid; height: 100vh; height: 100dvh; min-height: 0; background: var(--tr-surface); color: var(--tr-on-surface);
		grid-template-columns: auto minmax(0, 1fr) auto;
		grid-template-rows: auto minmax(0, 1fr) auto;
		grid-template-areas: 'hd hd hd' 'sb main as' 'ft ft ft';
	}
	.shell[data-narrow='true'] { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'hd' 'main' 'ft'; }
	.hd { grid-area: hd; min-width: 0; }
	.sb { grid-area: sb; min-height: 0; overflow: hidden; }
	main { grid-area: main; min-width: 0; min-height: 0; overflow: auto; outline: none; }
	.as { grid-area: as; position: relative; width: var(--aside-w); min-height: 0; background: var(--tr-surface-container-low); border-left: 1px solid var(--tr-outline-variant); }
	.as-body { height: 100%; overflow: auto; padding: 12px; }
	.ft { grid-area: ft; min-width: 0; display: flex; align-items: center; gap: 12px; min-height: var(--tr-control-h-sm); padding: 0 var(--tr-space-3); background: var(--tr-surface-container); border-top: 1px solid var(--tr-outline-variant); font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
	.grip { position: absolute; left: -4px; top: 0; bottom: 0; width: 8px; cursor: col-resize; z-index: 5; touch-action: none; }
	.grip::after { content: ''; position: absolute; left: 3px; top: 0; bottom: 0; width: 2px; background: transparent; transition: background-color var(--tr-dur) var(--tr-ease); }
	.grip:hover::after, .grip:focus-visible::after, .shell[data-resizing='true'] .grip::after { background: var(--tr-primary); }
	.grip:focus-visible { outline: none; }
	.shell[data-resizing='true'] { user-select: none; }
</style>
