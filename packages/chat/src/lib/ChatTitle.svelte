<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Button } from '@ruckc/truss-ui';
	import RenameField from './internal/RenameField.svelte';

	let {
		title,
		onrename,
		renameLabel = 'Rename',
		actions,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'title'> & {
		/** The conversation's title. */
		title: string;
		/** The reader renamed it (the pencil button, a double-click on the title, or `rename()`). Receives the trimmed title; blank or unchanged is dropped. Without it the title is read-only and has no rename button. */
		onrename?: (title: string) => void;
		/** Accessible name of the rename button and field. */
		renameLabel?: string;
		/** Buttons or a menu placed after the title (archive, share, ...). */
		actions?: Snippet;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<div>`. `class` is added to it. */
		class?: string;
	} = $props();

	let editing = $state(false);
	let root: HTMLDivElement;
	/** Start renaming in place. Does nothing without `onrename`. */
	export function rename() {
		if (onrename) editing = true;
	}
	async function stop(text?: string) {
		if (text !== undefined) onrename?.(text);
		editing = false;
		await tick();
		root.querySelector<HTMLElement>('.edit')?.focus();
	}
</script>

<div {...rest} bind:this={root} class={['row', klass]}>
	{#if editing}
		<RenameField value={title} label={renameLabel} oncommit={stop} oncancel={() => stop()} />
	{:else}
		<span class="text" role="heading" aria-level="2" ondblclick={rename}>{title}</span>
		{#if onrename}<Button class="edit" variant="minimal" size="sm" icon="edit" aria-label={renameLabel} onclick={rename} />{/if}
	{/if}
	{#if actions}<div class="actions">{@render actions()}</div>{/if}
</div>

<style>
	.row { display: flex; align-items: center; gap: var(--tr-space-1); min-width: 0; }
	.text { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
	.actions { display: flex; align-items: center; gap: var(--tr-space-1); margin-inline-start: auto; flex: none; }
</style>
