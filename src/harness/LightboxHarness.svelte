<script lang="ts">
	import { Button, Lightbox } from '#lib';
	import { fn } from './kit';
	import { pic } from './media-fixtures';

	let { count = 3, captions = true, open = false, index = 0, ...rest }: { count?: number; captions?: boolean; open?: boolean; index?: number; [k: string]: any } = $props();
	// svelte-ignore state_referenced_locally
	let isOpen = $state(open);
	// svelte-ignore state_referenced_locally
	let at = $state(index);
	// a test can drive `open` from outside (bound through `__h.set`)
	$effect(() => { isOpen = open; });
	const items = $derived(Array.from({ length: count }, (_, i) => ({ src: pic(i + 1), alt: `Picture ${i + 1}`, caption: captions ? `Caption ${i + 1}` : undefined })));
	const closed = fn('close');
	const changed = fn('change');
</script>

<Button onclick={() => (isOpen = true)} data-testid="opener">Open viewer</Button>
<span data-testid="state">{isOpen ? 'open' : 'closed'}:{at}</span>
<Lightbox {items} bind:open={isOpen} bind:index={at} onclose={() => closed()} onchange={(i) => changed(i)} data-testid="lb" {...rest} />
