<script lang="ts">
	let { href, title }: { href?: string; title: string } = $props();
</script>

{#if href}
	<div class="s"><a {href} data-title>{title}</a></div>
{:else}
	<div class="s"><span data-title>{title}</span></div>
{/if}
