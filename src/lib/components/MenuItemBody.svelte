<script lang="ts">
	import Kbd from './Kbd.svelte';
	import RelativeTime from './RelativeTime.svelte';
	import Icon from '../icons/Icon.svelte';
	import type { MenuItem } from '../types.js';

	/** `newTab`: the item is a link that opens in a new tab; the text is added to its name (visually hidden) after a trailing external-link icon. */
	let { item, id, newTab }: { item: Pick<MenuItem, 'label' | 'description' | 'meta' | 'time' | 'shortcut' | 'tooltip'>; id: string; newTab?: string } = $props();
</script>

<span class="text">
	<span class="lbl" id={id + "-l"}>{item.label}{#if newTab}<span class="tr-visually-hidden">{` ${newTab}`}</span>{/if}</span>
	{#if item.description}<span class="desc" id={id + "-d"}>{item.description}</span>{/if}
</span>
{#if item.meta}<span class="meta" id={id + "-m"}>{item.meta}</span>{/if}
{#if item.time !== undefined}
	<RelativeTime value={item.time} format="narrow" live class="time" aria-hidden="true" />
	<RelativeTime value={item.time} live class="tr-visually-hidden" id={id + "-r"} />
{/if}
{#if item.shortcut}<Kbd keys={item.shortcut} />{/if}
{#if newTab}<span class="nt"><Icon name="external-link" size={14} /></span>{/if}
{#if item.tooltip}<span class="tr-visually-hidden" id={id + "-t"}>{item.tooltip}</span>{/if}

<style>
	.text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
	.lbl, .desc { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.desc { font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); }
	.nt { display: inline-flex; flex: none; color: var(--tr-on-surface-variant); }
	.meta { flex: none; font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); white-space: nowrap; }
	/* a fixed floor and tabular figures, so a tick from "9m" to "10m" does not move the row */
	:global(.time) { flex: none; min-width: 4ch; text-align: end; font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); font-variant-numeric: tabular-nums; white-space: nowrap; }
</style>
