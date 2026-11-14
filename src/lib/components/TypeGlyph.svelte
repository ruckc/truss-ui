<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import { kindColor, kindIcons, kindOfType, type DataKind } from '../datatypes.js';

	let {
		kind,
		type,
		typeMap,
		label = false,
		size = 16,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
		/** The data kind: picks the glyph and the `--tr-type-<kind>` colour. Wins over `type`. */
		kind?: DataKind;
		/** A raw type name (`timestamptz`, `varchar(255)`, `int[]`) mapped to a kind with `kindOfType`; it is also the accessible name and the visible label. Without `kind` or `type` the kind is `string`. */
		type?: string;
		/** Overrides and extensions of the built-in type-name map, for `type`. */
		typeMap?: Record<string, DataKind>;
		/** Show the name beside the glyph: `true` for the type name (or the kind), or a string of your own. Without it the glyph stands alone as an image named by the same text. */
		label?: boolean | string;
		/** Glyph size in px. */
		size?: number;
	} = $props();

	const k = $derived<DataKind>(kind ?? (type ? kindOfType(type, typeMap) : 'string'));
	const name = $derived(type ?? k);
	const shown = $derived(typeof label === 'string' ? label : label ? name : undefined);
</script>

<span {...rest} class="tr-type-glyph {klass}" data-kind={k} style:color={kindColor(k)} role={shown === undefined ? 'img' : undefined} aria-label={shown === undefined ? name : undefined}>
	<Icon name={kindIcons[k]} {size} />{#if shown !== undefined}<span class="text">{shown}</span>{/if}
</span>

<style>
	.tr-type-glyph { display: inline-flex; align-items: center; gap: 4px; vertical-align: middle; font-size: var(--tr-text-sm); font-weight: 600; white-space: nowrap; }
</style>
