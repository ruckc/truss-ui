<script module lang="ts">
	export type StepperLabels = {
		/** Accessible name of the list of steps. */
		progress: string;
		/** Text after the label of an optional step. */
		optional: string;
	};
	const DEFAULTS: StepperLabels = { progress: 'Progress', optional: '· optional' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import type { Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';

	type Step = { id: string; label: string; description?: string; optional?: boolean; error?: boolean };

	let {
		steps,
		current = $bindable(0),
		orientation = 'horizontal',
		clickable = true,
		panel,
		labels
	}: {
		steps: Step[];
		/** Zero-based active step. */
		current?: number;
		orientation?: 'horizontal' | 'vertical';
		/** Allow jumping back to completed steps. */
		clickable?: boolean;
		/** Content for the active step, with navigation helpers. */
		panel?: Snippet<[index: number, api: { next: () => void; prev: () => void; first: boolean; last: boolean }]>;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<StepperLabels>;
	} = $props();
	const L = useLabels('Stepper', DEFAULTS, () => labels);

	const next = () => (current = Math.min(steps.length - 1, current + 1));
	const prev = () => (current = Math.max(0, current - 1));
</script>

<div class="st" data-orientation={orientation}>
	<ol aria-label={L.progress}>
		{#each steps as s, i (s.id)}
			{const state = $derived(s.error ? 'error' : i < current ? 'done' : i === current ? 'active' : 'todo')}
			<li data-state={state} aria-current={i === current ? 'step' : undefined}>
				<button type="button" disabled={!(clickable && i < current)} onclick={() => (current = i)}>
					<span class="dot">
						{#if state === 'done'}<Icon name="tick" />{:else if state === 'error'}<Icon name="cross" />{:else}{i + 1}{/if}
					</span>
					<span class="tx">
						<span class="lb">{s.label}{#if s.optional}<em> {L.optional}</em>{/if}</span>
						{#if s.description}<span class="ds">{s.description}</span>{/if}
					</span>
				</button>
				{#if i < steps.length - 1}<span class="ln" aria-hidden="true"></span>{/if}
			</li>
		{/each}
	</ol>
	{#if panel}<div class="panel" role="region" aria-live="polite">{@render panel(current, { next, prev, first: current === 0, last: current === steps.length - 1 })}</div>{/if}
</div>

<style>
	ol { display: flex; margin: 0; padding: 0; list-style: none; }
	[data-orientation='vertical'] ol { flex-direction: column; }
	[data-orientation='horizontal'] li { display: flex; align-items: flex-start; flex: 1; }
	[data-orientation='horizontal'] li:last-child { flex: none; }
	[data-orientation='horizontal'] .ln { flex: 1; min-width: 16px; height: 2px; margin: 15px 12px 0; background: var(--tr-outline-variant); }
	[data-orientation='vertical'] li { position: relative; }
	[data-orientation='vertical'] li:not(:last-child) { padding-bottom: 20px; }
	[data-orientation='vertical'] .ln { position: absolute; left: 15px; top: 36px; bottom: 4px; width: 2px; background: var(--tr-outline-variant); }
	li[data-state='done'] .ln { background: var(--tr-primary); }
	button { display: flex; align-items: flex-start; gap: 10px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; }
	button:not(:disabled) { cursor: pointer; }
	button:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); border-radius: var(--tr-radius-sm); }
	.dot { display: grid; place-items: center; flex: none; width: 32px; height: 32px; border-radius: 50%; border: 2px solid var(--tr-outline); background: var(--tr-surface); color: var(--tr-on-surface-variant); font-weight: 700; font-variant-numeric: tabular-nums; }
	.dot :global(svg) { width: 16px; height: 16px; }
	[data-state='active'] .dot { border-color: var(--tr-primary); background: var(--tr-primary); color: var(--tr-on-primary); }
	[data-state='done'] .dot { border-color: var(--tr-primary); background: var(--tr-primary-container); color: var(--tr-on-primary-container); }
	[data-state='error'] .dot { border-color: var(--tr-danger); background: var(--tr-danger-container); color: var(--tr-on-danger-container); }
	.tx { display: flex; flex-direction: column; padding-top: 5px; line-height: 1.25; }
	.lb { font-weight: 600; color: var(--tr-on-surface); }
	[data-state='todo'] .lb { color: var(--tr-on-surface-variant); }
	.lb em { font-weight: 400; font-style: normal; color: var(--tr-on-surface-variant); }
	.ds { font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
	.panel { margin-top: 16px; padding: 16px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container-low); }
</style>
