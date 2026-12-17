<script lang="ts">
	import type { Snippet } from 'svelte';
	import { attachTip } from '../tip.js';
	import Button from './Button.svelte';
	import Menu from './Menu.svelte';
	import Popover from './Popover.svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import type { IconSource, MenuEntry } from '../types.js';

	let {
		label,
		icon,
		items,
		variant = 'outlined',
		intent = 'neutral',
		size = 'md',
		align = 'start',
		iconOnly = false,
		collapseLabelBelow,
		tooltip,
		trigger,
		...rest
	}: {
		label: string;
		icon?: IconSource;
		items: MenuEntry[];
		variant?: 'filled' | 'tonal' | 'outlined' | 'minimal';
		intent?: 'primary' | 'neutral' | 'success' | 'warning' | 'danger';
		size?: 'sm' | 'md' | 'lg';
		/** The edge of the anchor the popover lines up with: `start` and `end` follow the text direction (`end` is the right edge in LTR, the left edge in RTL). */
		align?: 'start' | 'end';
		/** Show only the icon (label becomes the accessible name). */
		iconOnly?: boolean;
		/** Collapse to the icon below this viewport width in px (`true` = the app-wide narrow breakpoint, 640 by default). Needs `icon`; see Button. */
		collapseLabelBelow?: number | true;
		/** Hover/focus tooltip for the trigger: a string shows that text, and an icon-only trigger (`iconOnly`) shows its label automatically unless this is `false`. See Button. */
		tooltip?: string | false;
		/**
		 * Custom trigger content (an Avatar for an account menu, say), rendered inside the real button so `aria-haspopup`, `aria-expanded`, keyboard and focus stay as for any trigger.
		 * It replaces the button's label, icon and chevron (`variant`, `intent`, `size`, `icon`, `iconOnly` and `collapseLabelBelow` do not apply). The button needs an accessible name: `label` is used unless you pass `aria-label`, and it should contain any text the trigger shows (initials, say), so that speech input can activate it.
		 */
		trigger?: Snippet<[{ open: boolean }]>;
	} & Omit<HTMLButtonAttributes, 'children' | 'onclick'> = $props(); // any other attribute (`data-testid`, `id`, `title`, ...) is forwarded to the trigger button, not the wrapper

	let open = $state(false);
	let host: HTMLDivElement;
	const triggerEl = () => host?.querySelector<HTMLButtonElement>('button');
	const uid = $props.id();
	let custom = $state<HTMLButtonElement>();
	// An unkeyed `{#each}` reuses this instance for a different item when the list changes: an open menu would then stay open over
	// (and act on) another item's trigger, so a change of `label` (the item's identity) closes it.
	let shownFor: string | undefined;
	$effect.pre(() => {
		if (shownFor !== undefined && label !== shownFor) open = false;
		shownFor = label;
	});
	$effect(() => {
		if (!custom || typeof tooltip !== 'string') return;
		return attachTip(custom, { id: uid, text: () => tooltip as string });
	});
</script>

<div class="tr-anchor mb" bind:this={host}>
	{#if trigger}
		<button bind:this={custom} type="button" {...rest} class={['tr-mb-trigger', rest.class]} aria-label={rest['aria-label'] ?? label} aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)}>{@render trigger({ open })}</button>
	{:else if iconOnly}
		<Button {...rest} {variant} {intent} {size} {tooltip} icon={icon ?? 'more'} aria-label={label} aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)} />
	{:else}
		<Button {...rest} {variant} {intent} {size} {tooltip} {icon} {collapseLabelBelow} rightIcon="chevron-down" aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)}>{label}</Button>
	{/if}
	<Popover bind:open {align} onclose={(r) => r && triggerEl()?.focus()}>
		<Menu {items} {label} autofocus onclose={() => { open = false; triggerEl()?.focus(); }} />
	</Popover>
</div>

<style>
	.mb { display: inline-block; min-width: 0; max-width: 100%; }
	.tr-mb-trigger { display: inline-flex; align-items: center; justify-content: center; padding: 2px; border: 0; border-radius: 50%; background: none; color: inherit; font: inherit; cursor: pointer; }
	.tr-mb-trigger:hover { background: var(--tr-surface-container-high); }
	.tr-mb-trigger:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
</style>
