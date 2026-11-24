<script lang="ts">
	import { cssvars } from '../cssvars.js';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		ratio = 16 / 9,
		class: klass = '',
		children,
		...rest
	}: { ratio?: number | string; class?: string; children?: Snippet } & HTMLAttributes<HTMLDivElement> = $props();
	const css = $derived(typeof ratio === 'string' ? ratio.replace(':', ' / ') : String(ratio));
</script>

<div class="ar {klass}" {@attach cssvars(() => ({ 'aspect-ratio': css }))} {...rest}>{@render children?.()}</div>

<style>
	.ar { position: relative; width: 100%; overflow: hidden; }
</style>
