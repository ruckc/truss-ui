<script lang="ts">
	import { untrack } from 'svelte';
	import { Input } from '@ruckc/truss-ui';

	let {
		value,
		label,
		oncommit,
		oncancel
	}: {
		/** The text to start from. */
		value: string;
		/** Accessible name of the field. */
		label: string;
		/** Enter or leaving the field with a changed, non-blank text. */
		oncommit: (text: string) => void;
		/** Escape, or leaving the field with nothing new (blank or unchanged). */
		oncancel: () => void;
	} = $props();

	const start = untrack(() => value);
	let draft = $state(start);
	let done = false;
	function finish(commit: boolean) {
		if (done) return;
		done = true;
		const text = draft.trim();
		if (commit && text && text !== start) oncommit(text);
		else oncancel();
	}
	const focus = (el: HTMLElement) => {
		const input = el.querySelector('input')!;
		input.focus();
		input.select();
	};
	function onkeydown(e: KeyboardEvent) {
		if (e.isComposing || e.keyCode === 229) return;
		if (e.key === 'Enter') {
			e.preventDefault();
			finish(true);
		} else if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			finish(false);
		}
	}
</script>

<div class="rename" {@attach focus}>
	<Input bind:value={draft} size="sm" aria-label={label} {onkeydown} onblur={() => finish(true)} />
</div>

<style>
	.rename { flex: 1; min-width: 0; }
</style>
