<script lang="ts">
	import Kbd from './Kbd.svelte';
	import type { MenuItem } from '../types.js';

	let { item, id }: { item: Pick<MenuItem, 'label' | 'description' | 'meta' | 'shortcut' | 'tooltip'>; id: string } = $props();
</script>

<span class="text">
	<span class="lbl" id={id + "-l"}>{item.label}</span>
	{#if item.description}<span class="desc" id={id + "-d"}>{item.description}</span>{/if}
</span>
{#if item.meta}<span class="meta" id={id + "-m"}>{item.meta}</span>{/if}
{#if item.shortcut}<Kbd keys={item.shortcut} />{/if}
{#if item.tooltip}<span class="tr-visually-hidden" id={id + "-t"}>{item.tooltip}</span>{/if}

<style>
	.text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
	.lbl, .desc { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.desc { font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); }
	.meta { flex: none; font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); white-space: nowrap; }
</style>
