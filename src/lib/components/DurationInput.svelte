<script module lang="ts">
	import type { DurationUnit } from '../duration.js';
	export type DurationInputLabels = {
		/** Accessible name of the button that opens the editor. */
		edit: string;
		/** Accessible name of the preset group. */
		presets: string;
		/** Text of the button that clears the value. */
		clear: string;
		/** Text of the button that closes the popover. */
		done: string;
		/** Error for a typed duration that does not parse. */
		invalid: string;
		/** Placeholder example, from a formatted duration (when no `placeholder` is given). */
		example: (formatted: string) => string;
		/** Label of the number field of a unit. */
		unit: (unit: DurationUnit) => string;
	};
	const DEFAULTS: DurationInputLabels = {
		edit: 'Edit duration',
		presets: 'Presets',
		clear: 'Clear',
		done: 'Done',
		invalid: 'Try 1h 30m, 90m, 1:30 or PT1H30M',
		example: (f) => `e.g. ${f}`,
		unit: (u) => ({ d: 'days', h: 'hours', m: 'minutes', s: 'seconds' })[u]
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import Button from './Button.svelte';
	import NumberInput from './NumberInput.svelte';
	import Popover from './Popover.svelte';
	import { decompose, formatDuration, parseDuration, UNIT_SECONDS } from '../duration.js';

	let {
		value = $bindable(null),
		label,
		ariaLabel,
		units = ['d', 'h', 'm'],
		min = 0,
		max,
		presets = [900, 1800, 3600, 4 * 3600, 86400],
		placeholder,
		disabled = false,
		error,
		labels
	}: {
		/** Seconds. */
		value?: number | null;
		label?: string;
		/** Accessible name when no visible `label` is shown. */
		ariaLabel?: string;
		/** Enabled units, any of d/h/m/s. A bare number is read in the smallest one. */
		units?: DurationUnit[];
		min?: number;
		max?: number;
		presets?: number[];
		placeholder?: string;
		disabled?: boolean;
		error?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<DurationInputLabels>;
	} = $props();
	const L = useLabels('DurationInput', DEFAULTS, () => labels);

	const id = $props.id();
	const order: DurationUnit[] = ['d', 'h', 'm', 's'];
	const active = $derived(order.filter((u) => units.includes(u)));
	let open = $state(false);
	let text = $state('');
	let bad = $state(false);
	let input: HTMLInputElement;

	$effect(() => { text = value == null ? '' : formatDuration(value, active); bad = false; });

	const clamp = (s: number) => Math.min(max ?? Infinity, Math.max(min, s));
	function commit() {
		const t = text.trim();
		if (!t) { value = null; bad = false; return; }
		const s = parseDuration(t, active);
		bad = s == null;
		if (s != null) { value = clamp(s); text = formatDuration(value, active); }
	}
	const parts = $derived(decompose(value ?? 0, active));
	function setPart(u: DurationUnit, n: number | null) {
		const next = { ...parts, [u]: Math.max(0, n ?? 0) };
		value = clamp(active.reduce((a, k) => a + next[k] * UNIT_SECONDS[k], 0));
	}
	/** A unit's cap is the size of the next larger enabled unit (so 60 min rolls into hours). */
	const cap = (u: DurationUnit) => {
		const i = active.indexOf(u);
		return i > 0 ? UNIT_SECONDS[active[i - 1]] / UNIT_SECONDS[u] - 1 : undefined;
	};
	const msg = $derived(error ?? (bad ? L.invalid : undefined));
</script>

<div class="tr-field">
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="tr-anchor">
		<div class="tr-control" data-trail="true" data-invalid={!!msg} data-disabled={disabled}>
			<input
				class="tr-bare" {id} aria-label={label ? undefined : ariaLabel} bind:this={input} bind:value={text} {disabled} autocomplete="off"
				placeholder={placeholder ?? L.example(formatDuration(5400, active))} role="combobox" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${id}-pop` : undefined}
				aria-invalid={!!msg || undefined} aria-describedby={msg ? `${id}-msg` : undefined} onblur={commit}
				onkeydown={(e) => {
					if (e.key === 'Enter') commit();
					else if (e.key === 'ArrowDown' && e.altKey) open = true;
					else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
						e.preventDefault();
						const stepS = UNIT_SECONDS[active.at(-1)!] * (active.at(-1) === 'm' ? 5 : 1);
						value = clamp((value ?? 0) + (e.key === 'ArrowUp' ? stepS : -stepS));
					}
				}}
			/>
			<Button variant="minimal" intent="neutral" size="sm" icon="clock" aria-label={L.edit} {disabled} onclick={() => (open = !open)} />
		</div>
		<Popover bind:open onclose={(r) => r && input.focus()}>
			<div class="panel" id="{id}-pop" role="dialog" aria-label={label ?? ariaLabel ?? L.edit}>
				<div class="fields">
					{#each active as u (u)}
						<NumberInput label={L.unit(u)} min={0} max={cap(u)} bind:value={() => parts[u], (n) => setPart(u, n)} />
					{/each}
				</div>
				{#if presets.length}
					<div class="presets" role="group" aria-label={L.presets}>
						{#each presets as p}<Button size="sm" variant={value === p ? 'tonal' : 'outlined'} intent="neutral" onclick={() => (value = clamp(p))}>{formatDuration(p, active)}</Button>{/each}
					</div>
				{/if}
				<div class="foot">
					<Button variant="minimal" size="sm" onclick={() => (value = null)}>{L.clear}</Button>
					<Button variant="tonal" size="sm" onclick={() => { open = false; input.focus(); }}>{L.done}</Button>
				</div>
			</div>
		</Popover>
	</div>
	{#if msg}<div class="tr-hint" id="{id}-msg" data-error="true">{msg}</div>{/if}
</div>

<style>
	.panel { width: 320px; max-width: calc(100vw - 32px); padding: 10px; }
	.fields { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 8px; }
	.presets { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 10px; }
	.foot { display: flex; justify-content: space-between; margin-top: 10px; padding-top: 6px; border-top: 1px solid var(--tr-outline-variant); }
</style>
