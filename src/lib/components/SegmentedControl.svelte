<script lang="ts">
	import Icon from '../icons/Icon.svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import type { IconSource } from '../types.js';

	let {
		options,
		value = $bindable(),
		size = 'md',
		fill = false,
		label = 'Options',
		onchange,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onchange' | 'class' | 'role' | 'onkeydown'> & {
		/** Other attributes (`data-testid`, `id`, ...) go to the `role="radiogroup"` root `<div>`. `class` is added to it. */
		class?: string;
		/** Called with the new value after the user picks an option (click or arrow keys). Not called for programmatic changes to `value` or when the option is already selected. */
		onchange?: (value: string) => void;
		options: { value: string; label?: string; /** Name for icon-only options (defaults to the value). */ ariaLabel?: string; icon?: IconSource; disabled?: boolean }[];
		value?: string;
		size?: 'sm' | 'md';
		fill?: boolean;
		label?: string;
	} = $props();

	let root: HTMLDivElement;
	const current = $derived(value ?? options.find((o) => !o.disabled)?.value);

	const rootClass = $derived('seg ' + klass);
	function pick(v: string) {
		const changed = v !== current;
		value = v;
		if (changed) onchange?.(v);
	}

	function onKey(e: KeyboardEvent) {
		const enabled = options.filter((o) => !o.disabled);
		const i = enabled.findIndex((o) => o.value === current);
		const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
		if (!d) return;
		e.preventDefault();
		const next = enabled[(i + d + enabled.length) % enabled.length];
		pick(next.value);
		root.querySelector<HTMLElement>(`[data-v="${CSS.escape(next.value)}"]`)?.focus();
	}
</script>

<!-- svelte-ignore a11y_interactive_supports_focus -->
<div {...rest} class={rootClass} bind:this={root} role="radiogroup" aria-label={label} data-size={size} data-fill={fill} onkeydown={onKey}>
	{#each options as o (o.value)}
		<button
			type="button" role="radio" data-v={o.value} aria-label={o.label ? undefined : (o.ariaLabel ?? o.value)} aria-checked={o.value === current} disabled={o.disabled}
			tabindex={o.value === current ? 0 : -1} onclick={() => pick(o.value)}
		>
			{#if o.icon}<Icon name={o.icon} />{/if}{#if o.label}{o.label}{/if}
		</button>
	{/each}
</div>

<style>
	.seg { display: inline-flex; padding: 2px; gap: 2px; background: var(--tr-surface-container-high); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-control, var(--tr-radius-md)); box-shadow: var(--tr-track-shadow, none); }
	.seg[data-fill='true'] { display: flex; }
	.seg[data-fill='true'] button { flex: 1; }
	button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: calc(var(--tr-control-h) - 6px); min-width: 28px; padding: 0 12px; border: 0; border-radius: var(--tr-radius-control-item, var(--tr-radius-sm)); background: none; color: var(--tr-on-surface-variant); font: 600 var(--tr-text-md) var(--tr-font-sans); cursor: pointer; transition: background-color var(--tr-dur) var(--tr-ease), color var(--tr-dur) var(--tr-ease); }
	.seg[data-size='sm'] button { height: var(--tr-badge-h); padding: 0 8px; font-size: var(--tr-text-sm); }
	button:hover:not(:disabled):not([aria-checked='true']) { background: var(--tr-surface-container-highest); color: var(--tr-on-surface); }
	button[aria-checked='true'] { background: var(--tr-surface); color: var(--tr-primary-text, var(--tr-primary)); box-shadow: var(--tr-elevation-1); }
	button:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	button:disabled { opacity: 0.45; cursor: not-allowed; }
</style>
