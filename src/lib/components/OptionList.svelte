<script lang="ts">
	import Icon from '../icons/Icon.svelte';
	import type { Option } from '../types.js';

	let {
		id,
		options,
		active = 0,
		selected,
		query = '',
		loading = false,
		emptyText = 'No matches',
		onchoose,
		onhover
	}: {
		id: string;
		options: Option[];
		active?: number;
		selected: string[];
		query?: string;
		loading?: boolean;
		emptyText?: string;
		onchoose: (o: Option) => void;
		onhover?: (i: number) => void;
	} = $props();

	// built in script so the template binds a plain string (an interpolated attribute adds hidden `?? ''` branches)
	const optionId = (i: number) => `${id}-opt-${i}`;
	const descId = (i: number) => `${id}-desc-${i}`;
	const nameId = (i: number) => `${id}-name-${i}`;

	function parts(label: string, q: string): [string, string, string] {
		const i = q ? label.toLowerCase().indexOf(q.toLowerCase()) : -1;
		return i < 0 ? [label, '', ''] : [label.slice(0, i), label.slice(i, i + q.length), label.slice(i + q.length)];
	}

	$effect(() => {
		options; // re-run when the list changes
		document.getElementById(`${id}-opt-${active}`)?.scrollIntoView({ block: 'nearest' });
	});
</script>

<ul {id} role="listbox" aria-busy={loading || undefined}>
	{#each options as o, i (o.value)}
		{@const [pre, hit, post] = parts(o.label, query)}
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<li
			id={optionId(i)}
			role="option"
			aria-selected={selected.includes(String(o.value))}
			aria-disabled={o.disabled}
			aria-labelledby={nameId(i)}
			aria-describedby={o.description ? descId(i) : undefined}
			data-active={i === active}
			onpointerdown={(e) => e.preventDefault()}
			onpointermove={() => onhover?.(i)}
			onclick={() => !o.disabled && onchoose(o)}
		>
			{#if o.icon}<Icon name={o.icon} />{/if}
			<span class="text">
				<span id={nameId(i)}>{pre}{#if hit}<mark>{hit}</mark>{/if}{post}</span>
				{#if o.description}<small id={descId(i)}>{o.description}</small>{/if}
			</span>
			{#if selected.includes(String(o.value))}<Icon name="tick" />{/if}
		</li>
	{:else}
		<li class="empty" role="presentation">{loading ? 'Loading…' : emptyText}</li>
	{/each}
</ul>

<style>
	ul { margin: 0; padding: 4px; list-style: none; max-height: 240px; overflow-y: auto; }
	li { display: flex; align-items: center; gap: 8px; min-height: var(--tr-control-h); padding: 0 8px; border-radius: var(--tr-radius-sm); cursor: pointer; }
	.text { flex: 1; display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
	small { color: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); }
	mark { background: none; color: var(--tr-primary-text, var(--tr-primary)); font-weight: 700; }
	li[data-active='true'] { background: var(--tr-surface-container-highest); }
	li[aria-selected='true'] { font-weight: 600; }
	li[aria-disabled='true'] { opacity: 0.45; cursor: not-allowed; }
	li.empty { color: var(--tr-on-surface-variant); cursor: default; }
</style>
