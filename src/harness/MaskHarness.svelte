<script lang="ts">
	import { mask, type Masked } from '#lib';
	import { fn } from './kit';

	let { pattern = '(999) 999-9999', value = '', type = 'text' }: { pattern?: string; value?: string; type?: string } = $props();
	const seen = fn('mask');
	const onmask = (m: Masked) => seen(m.text, m.raw, m.complete);
</script>

<input aria-label="Masked" {type} {value} use:mask={{ pattern, onmask }} />
