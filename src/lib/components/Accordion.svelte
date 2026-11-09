<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';

	let {
		items,
		open = $bindable([]),
		multiple = false,
		native = false,
		name,
		ontoggle,
		title,
		body
	}: {
		items: { id: string; title: string; disabled?: boolean }[];
		/** Ids of expanded items. */
		open?: string[];
		multiple?: boolean;
		/**
		 * Render each item as a native `<details><summary>`: the items open before hydration and without JavaScript (the
		 * server markup carries the `open` attribute), and browser find-in-page expands a closed item that contains a match.
		 * `open` and `ontoggle` stay in sync with the native toggle event.
		 */
		native?: boolean;
		/** Native mode, `multiple` false: the `name` that groups the `<details>` so the browser keeps one open. Defaults to a generated name. */
		name?: string;
		/** Called with the item id and its new state when an item is opened or closed by the user. */
		ontoggle?: (id: string, open: boolean) => void;
		/** Optional rich title for an item (both modes); falls back to the item's `title` string. */
		title?: Snippet<[id: string]>;
		body: Snippet<[id: string]>;
	} = $props();

	const uid = $props.id();
	const group = $derived(multiple ? undefined : (name ?? uid));
	let root: HTMLDivElement;

	function set(id: string, want: boolean) {
		if (open.includes(id) === want) return;
		if (want) open = multiple ? [...open, id] : [id];
		else open = open.filter((x) => x !== id);
		ontoggle?.(id, want);
	}
	// Hydration: a visitor may have opened or closed native <details> before this component's listeners existed (slow
	// connection, or the scripts still loading), and those toggle events are gone. Adopt the markup's actual open state before
	// the template writes `open` back, so the items stay as the visitor left them. The server markup carries the initial
	// `open`, so an item whose DOM state differs from it was toggled by the visitor: the DOM wins for every item (also in
	// exclusive mode, where the browser keeps at most one `name`d <details> open) and `ontoggle` fires for each change.
	// Runs on the client only, before the template effects; a client-side mount finds no server markup and does nothing.
	$effect.pre(() => {
		untrack(() => {
			const srv = native ? document.querySelector(`[data-truss-acc="${uid}"]`) : null;
			if (!srv) return;
			const dets = srv.querySelectorAll<HTMLDetailsElement>(':scope > details');
			const before = open;
			const ids = items.map((it) => it.id);
			const now = items.filter((_, i) => dets[i].open).map((it) => it.id);
			const changed = ids.filter((id) => before.includes(id) !== now.includes(id));
			if (!changed.length) return;
			open = [...before.filter((id) => !ids.includes(id)), ...now];
			for (const id of changed) ontoggle?.(id, now.includes(id));
		});
	});
	function onKey(e: KeyboardEvent) {
		const btns = [...root.querySelectorAll<HTMLElement>('.hd:not(:disabled):not([aria-disabled="true"])')];
		const i = btns.indexOf(document.activeElement as HTMLElement);
		const to = e.key === 'ArrowDown' ? (i + 1) % btns.length : e.key === 'ArrowUp' ? (i - 1 + btns.length) % btns.length : e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : -1;
		if (to < 0) return;
		e.preventDefault();
		btns[to].focus();
	}
	// header/panel ids built in script: template string interpolation would add unreachable `?? ''` branches
	const hid = (id: string) => `${uid}-h-${id}`;
	const pid = (id: string) => `${uid}-p-${id}`;
</script>

{#snippet head(it: { id: string; title: string })}
	<Icon name="chevron-right" /><span class="t">{#if title}{@render title(it.id)}{:else}{it.title}{/if}</span>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="acc" class:native data-truss-acc={uid} bind:this={root} onkeydown={onKey}>
	{#each items as it (it.id)}
		{@const isOpen = open.includes(it.id)}
		{#if native}
			<details class="item" data-open={isOpen} open={isOpen} name={group} ontoggle={(e) => set(it.id, e.currentTarget.open)}>
				<summary class="hd" aria-disabled={it.disabled ? 'true' : undefined} tabindex={it.disabled ? -1 : undefined} onclick={(e) => { if (it.disabled) e.preventDefault(); }}>{@render head(it)}</summary>
				<div class="content">{@render body(it.id)}</div>
			</details>
		{:else}
			<div class="item" data-open={isOpen}>
				<h3>
					<button type="button" class="hd" id={hid(it.id)} aria-expanded={isOpen} aria-controls={pid(it.id)} disabled={it.disabled} onclick={() => set(it.id, !isOpen)}>
						{@render head(it)}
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
		{/if}
	{/each}
</div>

<style>
	.acc { border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); overflow: hidden; background: var(--tr-surface-container-low); }
	.item + .item { border-top: 1px solid var(--tr-outline-variant); }
	h3 { margin: 0; font-size: inherit; }
	/* The header grows with a wrapped title: block padding keeps the first line at the minimum control height, the chevron sits on the first line. */
	.hd { display: flex; align-items: flex-start; gap: 8px; box-sizing: border-box; width: 100%; min-height: calc(var(--tr-control-h) + 4px); height: auto; padding: max(var(--tr-space-2), calc((var(--tr-control-h) + 4px - 1em * var(--tr-leading-snug)) / 2)) var(--tr-space-3); border: 0; background: var(--tr-surface-container); color: var(--tr-on-surface); font: 600 var(--tr-text-md) var(--tr-font-sans); line-height: var(--tr-leading-snug); text-align: left; cursor: pointer; }
	.t { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	.hd:hover:not(:disabled):not([aria-disabled='true']) { background: var(--tr-surface-container-high); }
	.hd:disabled, .hd[aria-disabled='true'] { opacity: 0.45; cursor: not-allowed; }
	.hd:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--tr-primary); }
	.hd :global(svg) { flex: none; align-self: flex-start; margin-top: calc((1em * var(--tr-leading-snug) - 16px) / 2); transition: transform var(--tr-dur) var(--tr-ease); }
	.item[data-open='true'] .hd :global(svg) { transform: rotate(90deg); }
	.wrap { display: grid; grid-template-rows: 0fr; transition: grid-template-rows var(--tr-dur) var(--tr-ease); }
	.wrap[data-open='true'] { grid-template-rows: 1fr; border-top: 1px solid var(--tr-outline-variant); }
	.inner { overflow: hidden; }
	.content { padding: 12px; }

	/* native mode: <details><summary> with the same look */
	summary.hd { list-style: none; }
	summary.hd::-webkit-details-marker { display: none; }
	details[open] > summary.hd :global(svg) { transform: rotate(90deg); }
	details > .content { border-top: 1px solid var(--tr-outline-variant); }
	@supports selector(::details-content) {
		.native { interpolate-size: allow-keywords; }
		details::details-content { block-size: 0; overflow: clip; transition: block-size var(--tr-dur) var(--tr-ease), content-visibility var(--tr-dur) allow-discrete; }
		details[open]::details-content { block-size: auto; }
	}
	@media (prefers-reduced-motion: reduce) {
		.hd :global(svg), .wrap { transition: none; }
		details::details-content { transition: none; }
	}
</style>
