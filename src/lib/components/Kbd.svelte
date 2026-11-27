<script module lang="ts">
	export type KbdLabels = {
		/** Word between the steps of a key sequence (`g h`). */
		then: string;
		/** Display text of one key: `Ctrl`, `Shift`, `Alt`, `Esc`, `Space`, `Del`, `Tab`, or a symbol or letter. Return the name unchanged to keep it. */
		key: (name: string) => string;
	};
	const DEFAULTS: KbdLabels = { then: 'then', key: (name) => name };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { formatShortcut, isApple } from '../keys.js';

	let {
		keys,
		class: klass = '',
		labels
	}: {
		/** A key combination such as `mod+shift+p`, or a sequence such as `g h`. `mod` shows as ⌘ on Apple platforms and Ctrl elsewhere. */
		keys: string;
		class?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<KbdLabels>;
	} = $props();
	const L = useLabels('Kbd', DEFAULTS, () => labels);

	// The platform is resolved after mount so server and client markup agree
	let apple = $state(false);
	$effect(() => { apple = isApple(); });
	const steps = $derived(formatShortcut(keys, apple ? 'apple' : 'other'));
</script>

<span class="tr-kbd {klass}">
	{#each steps as step, s}
		{#if s > 0}<span class="then" aria-hidden="true">{L.then}</span>{/if}
		{#each step as k}<kbd>{L.key(k)}</kbd>{/each}
	{/each}
</span>

<style>
	.tr-kbd { display: inline-flex; align-items: center; gap: 3px; vertical-align: baseline; color: inherit; }
	kbd {
		display: inline-flex; align-items: center; justify-content: center; min-width: 1.5em; height: 1.5em; padding: 0 0.4em; box-sizing: border-box;
		font: 500 var(--tr-text-xs) / 1 var(--tr-font-mono); color: inherit;
		background: color-mix(in srgb, currentColor 10%, transparent);
		border: 1px solid color-mix(in srgb, currentColor 30%, transparent);
		border-bottom-width: 2px; border-radius: var(--tr-radius-kbd, var(--tr-radius-sm));
	}
	.then { font: var(--tr-text-xs) var(--tr-font-sans); opacity: 0.7; margin: 0 2px; }
</style>
