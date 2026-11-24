<script lang="ts">
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		ratio = 16 / 9,
		class: klass = '',
		children,
		...rest
	}: { ratio?: number | string; class?: string; children?: Snippet } & HTMLAttributes<HTMLDivElement> = $props();
	const uid = $props.id();
	const css = $derived(typeof ratio === 'string' ? ratio.replace(':', ' / ') : String(ratio));
</script>

<SsrStyle {uid} rules={{ '': { 'aspect-ratio': css } }} />
<div class="ar {klass}" data-sv={uid} {@attach cssvars(() => ({ 'aspect-ratio': css }))} {...rest}>{@render children?.()}</div>

<style>
	.ar { position: relative; width: 100%; overflow: hidden; }
</style>
