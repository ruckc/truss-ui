<script lang="ts">
	import { setContext, type Snippet } from 'svelte';
	import { roving } from '../roving.js';

	let {
		label,
		orientation = 'horizontal',
		children
	}: {
		/** Accessible name (required: a page can hold several toolbars). */
		label: string;
		orientation?: 'horizontal' | 'vertical';
		children: Snippet;
	} = $props();

	setContext('tr-toolbar', () => orientation);
</script>

<!-- One tab stop for the whole bar; arrow keys move between its controls (roving tabindex). -->
<div class="tb" role="toolbar" aria-label={label} aria-orientation={orientation} data-orientation={orientation} use:roving={() => ({ orientation })}>
	{@render children()}
</div>

<style>
	.tb { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
	.tb[data-orientation='vertical'] { display: inline-flex; flex-direction: column; flex-wrap: nowrap; align-items: stretch; }
</style>
