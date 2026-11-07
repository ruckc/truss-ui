<script lang="ts">
	import { getContext } from 'svelte';

	// The rule runs across the toolbar's main axis, so its own orientation is the opposite.
	const toolbar = getContext<(() => 'horizontal' | 'vertical') | undefined>('tr-toolbar');
	const own = $derived(toolbar?.() === 'vertical' ? 'horizontal' : 'vertical');
</script>

<div class="sep" role="separator" aria-orientation={own} data-orientation={own}></div>

<style>
	.sep { flex: none; background: var(--tr-outline-variant); }
	.sep[data-orientation='vertical'] { align-self: stretch; width: 1px; min-height: 1.25em; margin: 0 4px; }
	.sep[data-orientation='horizontal'] { height: 1px; margin: 4px 0; }
</style>
