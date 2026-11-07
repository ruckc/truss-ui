<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		start,
		center,
		end,
		brand,
		meta,
		links,
		children,
		variant = 'plain',
		contained = false,
		class: klass,
		...rest
	}: {
		/** Leading region (e.g. copyright). */
		start?: Snippet;
		/** Middle region (e.g. links). */
		center?: Snippet;
		/** Trailing region (e.g. social links). */
		end?: Snippet;
		/** Identity (e.g. a logo) at the start. With `brand`, `meta` or `links`, `start`/`center`/`end` are ignored. */
		brand?: Snippet;
		/** Small print (e.g. copyright) stacked directly under `brand`. */
		meta?: Snippet;
		/** One or more link groups, right-aligned on the same row when wide. Use `<NavList variant="inline">` or `<NavLink variant="inline">` so link text shares edges with `meta` and plain links. */
		links?: Snippet;
		/** Free-form content; replaces the three regions. */
		children?: Snippet;
		/** `bordered` adds a top border. */
		variant?: 'plain' | 'bordered';
		/** Align the content to the `Container` max-width and gutters while the background stays full-bleed. `true` is `lg`; sizes match `Container`. */
		contained?: boolean | 'sm' | 'md' | 'lg';
		class?: string;
	} & Omit<HTMLAttributes<HTMLElement>, 'children' | 'class'> = $props();
</script>

<!-- A page-level <footer> is the contentinfo landmark; keep a single one per page. -->
<footer {...rest} class={['ft', klass]} data-variant={variant} data-contained={contained === true ? 'lg' : contained || undefined}>
	{#if children}
		<div class="in free">{@render children()}</div>
	{:else if brand || meta || links}
		<div class="in sem">
			{#if brand || meta}<div class="bm">{#if brand}{@render brand()}{/if}{#if meta}<div class="meta">{@render meta()}</div>{/if}</div>{/if}
			{#if links}<div class="l">{@render links()}</div>{/if}
		</div>
	{:else}
		<div class="in">
			<div class="s">{#if start}{@render start()}{/if}</div>
			<div class="c">{#if center}{@render center()}{/if}</div>
			<div class="e">{#if end}{@render end()}{/if}</div>
		</div>
	{/if}
</footer>

<style>
	.ft { container-type: inline-size; background: var(--tr-surface-container); color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); }
	.ft[data-variant='bordered'] { border-top: 1px solid var(--tr-outline-variant); }
	.in { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px 16px; padding: 16px var(--tr-gutter, clamp(16px, 4vw, 32px)); }
	.ft[data-contained] { --_w: var(--tr-container-max); }
	.ft[data-contained='sm'] { --_w: 40rem; }
	.ft[data-contained='md'] { --_w: 56rem; }
	.ft[data-contained] .in { padding-inline: max(var(--tr-gutter, 16px), calc((100% - var(--_w)) / 2 + var(--tr-gutter, 16px))); }
	.in.sem { grid-template-columns: minmax(0, 1fr) minmax(0, auto); }
	.bm { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; min-width: 0; }
	.l { display: flex; align-items: center; flex-wrap: wrap; justify-content: flex-end; gap: 8px 24px; min-width: 0; }
	.in.free { display: block; }
	.s, .c, .e { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; min-width: 0; }
	.c { justify-content: center; }
	.e { justify-content: flex-end; }
	.s:empty, .c:empty, .e:empty { display: none; }
	/* each region keeps its own column, so an empty centre doesn't pull `end` into the middle */
	.s { grid-column: 1; } .c { grid-column: 2; } .e { grid-column: 3; }
	@container (max-width: 640px) {
		.in:not(.free) { grid-template-columns: minmax(0, 1fr); justify-items: start; }
		.s, .c, .e { grid-column: auto; }
		.c, .e, .l { justify-content: flex-start; }
	}
</style>
