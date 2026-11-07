<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';

	let {
		items,
		open = $bindable([]),
		multiple = false,
		body
	}: {
		items: { id: string; title: string; disabled?: boolean }[];
		/** Ids of expanded items. */
		open?: string[];
		multiple?: boolean;
		body: Snippet<[id: string]>;
	} = $props();

	const uid = $props.id();
	let root: HTMLDivElement;

	function toggle(id: string) {
		if (open.includes(id)) open = open.filter((x) => x !== id);
		else open = multiple ? [...open, id] : [id];
	}
	function onKey(e: KeyboardEvent) {
		const btns = [...root.querySelectorAll<HTMLButtonElement>('.hd:not(:disabled)')];
		const i = btns.indexOf(document.activeElement as HTMLButtonElement);
		const to = e.key === 'ArrowDown' ? (i + 1) % btns.length : e.key === 'ArrowUp' ? (i - 1 + btns.length) % btns.length : e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : -1;
		if (to < 0) return;
		e.preventDefault();
		btns[to].focus();
	}
	// header/panel ids built in script: template string interpolation would add unreachable `?? ''` branches
	const hid = (id: string) => `${uid}-h-${id}`;
	const pid = (id: string) => `${uid}-p-${id}`;
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="acc" bind:this={root} onkeydown={onKey}>
	{#each items as it (it.id)}
		{@const isOpen = open.includes(it.id)}
		<div class="item" data-open={isOpen}>
			<h3>
				<button type="button" class="hd" id={hid(it.id)} aria-expanded={isOpen} aria-controls={pid(it.id)} disabled={it.disabled} onclick={() => toggle(it.id)}>
					<Icon name="chevron-right" />{it.title}
				</button>
			</h3>
			<div class="wrap" data-open={isOpen}>
				<div class="inner">
					<div class="content" id={pid(it.id)} role="region" aria-labelledby={hid(it.id)} inert={!isOpen}>
						{@render body(it.id)}
					</div>
				</div>
			</div>
		</div>
	{/each}
</div>

<style>
	.acc { border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); overflow: hidden; background: var(--tr-surface-container-low); }
	.item + .item { border-top: 1px solid var(--tr-outline-variant); }
	h3 { margin: 0; font-size: inherit; }
	.hd { display: flex; align-items: center; gap: 8px; width: 100%; height: calc(var(--tr-control-h) + 4px); padding: 0 var(--tr-space-3); border: 0; background: var(--tr-surface-container); color: var(--tr-on-surface); font: 600 var(--tr-text-md) var(--tr-font-sans); text-align: left; cursor: pointer; }
	.hd:hover:not(:disabled) { background: var(--tr-surface-container-high); }
	.hd:disabled { opacity: 0.45; cursor: not-allowed; }
	.hd:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--tr-primary); }
	.hd :global(svg) { transition: transform var(--tr-dur) var(--tr-ease); }
	.item[data-open='true'] .hd :global(svg) { transform: rotate(90deg); }
	.wrap { display: grid; grid-template-rows: 0fr; transition: grid-template-rows var(--tr-dur) var(--tr-ease); }
	.wrap[data-open='true'] { grid-template-rows: 1fr; border-top: 1px solid var(--tr-outline-variant); }
	.inner { overflow: hidden; }
	.content { padding: 12px; }
</style>
