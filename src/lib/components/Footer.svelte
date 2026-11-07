<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		start,
		center,
		end,
		children,
		variant = 'plain',
		class: klass,
		...rest
	}: {
		/** Leading region (e.g. copyright). */
		start?: Snippet;
		/** Middle region (e.g. links). */
		center?: Snippet;
		/** Trailing region (e.g. social links). */
		end?: Snippet;
		/** Free-form content; replaces the three regions. */
		children?: Snippet;
		/** `bordered` adds a top border. */
		variant?: 'plain' | 'bordered';
		class?: string;
	} & Omit<HTMLAttributes<HTMLElement>, 'children' | 'class'> = $props();
</script>

<!-- A page-level <footer> is the contentinfo landmark; keep a single one per page. -->
<footer {...rest} class={['ft', klass]} data-variant={variant}>
	{#if children}
		<div class="in free">{@render children()}</div>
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
	.in.free { display: block; }
	.s, .c, .e { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; min-width: 0; }
	.c { justify-content: center; }
	.e { justify-content: flex-end; }
	.s:empty, .c:empty, .e:empty { display: none; }
	@container (max-width: 640px) {
		.in:not(.free) { grid-template-columns: minmax(0, 1fr); justify-items: start; }
		.c, .e { justify-content: flex-start; }
	}
</style>
