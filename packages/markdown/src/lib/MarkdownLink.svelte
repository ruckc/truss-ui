<script lang="ts">
	import type { Snippet } from 'svelte';
	import { use } from './context.js';

	/** A link node. `href` is already restricted to http, https and mailto by the parser. */
	let { href, children }: { href: string; children: Snippet } = $props();
	const ctx = use();
</script>

{#if ctx.link}{@render ctx.link({ href, children })}{:else}<a {href} target="_blank" rel="noopener noreferrer">{@render children()}</a>{/if}
