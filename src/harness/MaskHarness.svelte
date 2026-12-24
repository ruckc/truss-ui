<script lang="ts">
	import { maskInput, type Masked, type MaskOptions } from '#lib';
	import { fn } from './kit';

	let {
		pattern = '(999) 999-9999',
		value = '',
		type = 'text',
		inPlace = false
	}: { pattern?: string; value?: string; type?: string; inPlace?: boolean } = $props();
	const seen = fn('mask');
	const onmask = (m: Masked) => seen(m.text, m.raw, m.complete);
	// inPlace: one $state options object whose pattern field is edited, never replaced
	const opts: MaskOptions = $state({ pattern: '', onmask });
	$effect.pre(() => {
		opts.pattern = pattern;
	});
</script>

{#if inPlace}
	<input aria-label="Masked" {type} {value} {@attach maskInput(() => opts)} />
{:else}
	<input aria-label="Masked" {type} {value} {@attach maskInput(() => ({ pattern, onmask }))} />
{/if}
