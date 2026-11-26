<script lang="ts">
	import { mount, unmount } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import ToggleChip from './ToggleChip.svelte';
	import TooltipTip from './TooltipTip.svelte';
	import { registerTip, ignoresFocus, hoverGate } from '../tipguard.js';
	import { consumeEscape } from '../popover.js';
	import type { Intent, IconSource } from '../types.js';

	type ChipOption = {
		value: string;
		label: string;
		icon?: IconSource;
		/** Secondary text. Shown in a tooltip (`layout="inline"`) or under the chip (`layout="list"`); linked with `aria-describedby` either way. */
		description?: string;
		disabled?: boolean;
		/** A custom `#rrggbb` colour for this chip when pressed; wins over the group's `color`. */
		color?: string;
	};

	let {
		options,
		multiple = false,
		value = $bindable(),
		allowEmpty,
		label = 'Options',
		size = 'md',
		intent = 'primary',
		color,
		check = false,
		layout = 'inline',
		onchange,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onchange' | 'class' | 'role' | 'aria-label'> & {
		options: ChipOption[];
		/** Several chips can be pressed at once; `value` is then a `string[]`. */
		multiple?: boolean;
		/** `string[]` when `multiple`, otherwise the pressed value or `undefined`. */
		value?: string | string[] | undefined;
		/** Whether the last pressed chip can be released. Defaults to `true` when `multiple`, `false` otherwise. */
		allowEmpty?: boolean;
		/** Accessible name of the group. */
		label?: string;
		size?: 'sm' | 'md';
		intent?: Intent;
		/** A custom `#rrggbb` colour for the pressed chips; it overrides `intent`, and an option's own `color` overrides it. Text is chosen to read at 4.5:1. */
		color?: string;
		/** Show a check mark on pressed chips. */
		check?: boolean;
		/** `inline` wraps the chips in a row (descriptions appear in a tooltip); `list` stacks them and shows each description under its chip. */
		layout?: 'inline' | 'list';
		onchange?: (value: string | string[] | undefined) => void;
		/** Other attributes (`data-testid`, `id`, ...) go to the `role="group"` root `<div>`. `class` is added to it. */
		class?: string;
	} = $props();

	const uid = $props.id();
	const rootClass = $derived('group ' + klass);
	const descId = (v: string) => `${uid}-desc-${v}`;
	const wrapId = (v: string) => `${uid}-wrap-${v}`;
	const selected = $derived(multiple ? (Array.isArray(value) ? value : []) : value === undefined || Array.isArray(value) ? [] : [value]);
	const empty = $derived(allowEmpty ?? multiple);

	/** Shows the option's description in the same bubble as Button's `shortcut`, on hover (after a delay) or focus. */
	function tip(text: string) {
		return (node: HTMLElement) => {
			let timer: ReturnType<typeof setTimeout>;
			let bubble: ReturnType<typeof mount> | undefined;
			const show = (now: boolean) => {
				clearTimeout(timer);
				timer = setTimeout(() => {
					if (bubble) return;
					bubble = mount(TooltipTip, { target: node.closest('dialog') ?? document.body, props: { anchor: node, id: `${node.id}-tip`, text } });
				}, now ? 0 : 350);
			};
			const hide = () => {
				clearTimeout(timer);
				if (bubble) unmount(bubble);
				bubble = undefined;
			};
			const gate = hoverGate(() => show(false));
			const enter = () => { if (gate.enter()) show(false); }, leave = () => { gate.leave(); hide(); }, focus = () => { if (!ignoresFocus(node)) show(true); };
			const unregister = registerTip(hide);
			const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && bubble) { consumeEscape(e); hide(); } };
			node.addEventListener('pointerenter', enter);
			node.addEventListener('pointerleave', leave);
			node.addEventListener('pointermove', gate.move);
			node.addEventListener('pointerdown', hide);
			node.addEventListener('focusin', focus);
			node.addEventListener('focusout', hide);
			addEventListener('keydown', esc);
			return () => {
				unregister();
				hide();
				node.removeEventListener('pointerenter', enter);
				node.removeEventListener('pointerleave', leave);
				node.removeEventListener('pointermove', gate.move);
				node.removeEventListener('pointerdown', hide);
				node.removeEventListener('focusin', focus);
				node.removeEventListener('focusout', hide);
				removeEventListener('keydown', esc);
			};
		};
	}

	function set(v: string, on: boolean) {
		if (multiple) {
			const next = on ? [...selected.filter((x) => x !== v), v] : selected.filter((x) => x !== v);
			if (!next.length && !empty) return;
			value = options.map((o) => o.value).filter((x) => next.includes(x)); // keep option order
		} else {
			if (!on && !empty) return;
			value = on ? v : undefined;
		}
		onchange?.(value);
	}
</script>

{#snippet chip(o: ChipOption)}
	<!-- function binding: the chip always reads the group's state, so a refused toggle (last chip, !allowEmpty) snaps back -->
	<ToggleChip bind:pressed={() => selected.includes(o.value), (p) => set(o.value, p)} {size} {intent} color={o.color ?? color} {check} icon={o.icon} disabled={o.disabled} data-v={o.value} aria-describedby={o.description ? descId(o.value) : undefined}>{o.label}</ToggleChip>
{/snippet}

<div {...rest} class={rootClass} role="group" aria-label={label} data-layout={layout}>
	{#each options as o (o.value)}
		{#if !o.description}
			{@render chip(o)}
		{:else if layout === 'list'}
			<div class="item">
				{@render chip(o)}
				<small id={descId(o.value)}>{o.description}</small>
			</div>
		{:else}
			<span class="tipped" id={wrapId(o.value)} {@attach tip(o.description)}>
				{@render chip(o)}
				<span class="tr-visually-hidden" id={descId(o.value)}>{o.description}</span>
			</span>
		{/if}
	{/each}
</div>

<style>
	.group { display: flex; flex-wrap: wrap; gap: var(--tr-space-2); max-width: 100%; }
	.group[data-layout='list'] { flex-direction: column; align-items: flex-start; }
	.item { display: flex; flex-direction: column; gap: 2px; align-items: flex-start; }
	.item small { padding-inline: var(--tr-space-2); color: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); }
	.tipped { display: inline-flex; }
</style>
