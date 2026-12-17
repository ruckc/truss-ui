<script lang="ts">
	import type { Snippet } from 'svelte';
	import { use } from './context.js';

	/** A link node. The parser already restricted `href` to http, https and mailto, and with `allowRelative` to `/` paths and `#` fragments, which stay in this tab. */
	let { href, children }: { href: string; children: Snippet } = $props();
	const ctx = use();
	const external = $derived(/^[^/#]/.test(href));
</script>

{#if ctx.link}{@render ctx.link({ href, children })}{:else}<a {href} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined}>{@render children()}</a>{/if}
