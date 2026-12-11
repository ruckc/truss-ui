<script lang="ts">
	/**
	 * @internal The compact native `<select>` of a transport bar: MediaPlayer's captions menu and PlaybackControls' speed menu. Native, so it opens
	 * the platform picker on touch devices and answers every key a select should.
	 */
	let { items, selected, label, onselect, class: klass = '' }: {
		/** The option texts, in order. */
		items: string[];
		/** The index of the selected option. */
		selected: number;
		/** Accessible name. */
		label: string;
		/** Called with the index the user picked. */
		onselect: (index: number) => void;
		class?: string;
	} = $props();
	/** Built here, not in the template: `tr-tselect {klass}` would add an unreachable `?? ''` branch. */
	const cls = $derived('tr-tselect ' + klass);
</script>

<select class={cls} aria-label={label} onchange={(e) => onselect(e.currentTarget.selectedIndex)}>
	{#each items as item, i (i)}<option selected={selected === i}>{item}</option>{/each}
</select>

<style>
	.tr-tselect { font: 500 var(--tr-text-sm) var(--tr-font-sans); color: var(--tr-on-surface); background: var(--tr-surface); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); height: 28px; padding: 0 var(--tr-space-1); }
	.tr-tselect:focus-visible { outline: 2px solid var(--tr-primary); }
</style>
