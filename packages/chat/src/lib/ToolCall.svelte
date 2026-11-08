<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Icon } from '@ruckc/truss-ui';

	type Status = 'pending' | 'in_progress' | 'completed' | 'failed';

	let {
		name,
		status = 'pending',
		formatName,
		labels,
		open = $bindable(false),
		details,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class'> & {
		/** The tool's display name. Pass a raw identifier together with `formatName` to tidy it. */
		name: string;
		/** Where the call is. Shown as an icon (a spinner while `in_progress`) and always as a text label, never by colour alone. */
		status?: Status;
		/** Turns `name` into what is displayed, e.g. `formatToolName`, which strips an `mcp__server__` prefix and replaces underscores with spaces (`mcp__github__create_issue` becomes `create issue`). */
		formatName?: (name: string) => string;
		/** Replaces the status texts, e.g. for another language. Missing keys keep the defaults: Pending, Running, Done, Failed. */
		labels?: Partial<Record<Status, string>>;
		/** Whether the details are shown. Bindable. Only used when `details` is given. */
		open?: boolean;
		/** Expandable content (arguments, output, an error). The row becomes a disclosure button with `aria-expanded`. */
		details?: Snippet;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<div>`. `class` is added to it. */
		class?: string;
	} = $props();

	const uid = $props.id();
	const DEFAULTS: Record<Status, string> = { pending: 'Pending', in_progress: 'Running', completed: 'Done', failed: 'Failed' };
	const ICONS = { pending: 'clock', in_progress: 'refresh', completed: 'success', failed: 'error' } as const;
	const shown = $derived(formatName ? formatName(name) : name);
	const statusText = $derived(labels?.[status] ?? DEFAULTS[status]);
</script>

{#snippet row()}
	<span class="icon"><Icon name={ICONS[status]} spin={status === 'in_progress'} /></span>
	<span class="name">{shown}</span>
	<span class="status">{statusText}</span>
{/snippet}

<div {...rest} class={['tool', klass]} data-status={status}>
	{#if details}
		<button type="button" class="row" aria-expanded={open} aria-controls="{uid}-details" onclick={() => (open = !open)}>
			{@render row()}
			<span class="chev" data-open={open}><Icon name="chevron-down" /></span>
		</button>
		{#if open}<div class="details" id="{uid}-details">{@render details()}</div>{/if}
	{:else}
		<div class="row">{@render row()}</div>
	{/if}
</div>

<style>
	.tool { max-width: 100%; min-width: 0; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container-low); font-size: var(--tr-text-sm); }
	.row { display: flex; align-items: center; gap: var(--tr-space-2); width: 100%; min-height: var(--tr-control-h-sm); padding: 2px var(--tr-space-2); box-sizing: border-box; border: 0; background: none; color: var(--tr-on-surface); font: inherit; text-align: start; }
	button.row { cursor: pointer; border-radius: var(--tr-radius-md); }
	button.row:hover { background: var(--tr-surface-container); }
	button.row:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.icon { display: inline-flex; flex: none; color: var(--tr-on-surface-variant); }
	[data-status='completed'] .icon { color: var(--tr-success); }
	[data-status='failed'] .icon { color: var(--tr-danger); }
	[data-status='in_progress'] .icon { color: var(--tr-primary); }
	.name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
	.status { flex: none; color: var(--tr-on-surface-variant); }
	[data-status='failed'] .status { color: var(--tr-danger); font-weight: 600; }
	.chev { display: inline-flex; flex: none; color: var(--tr-on-surface-variant); transition: transform var(--tr-dur) var(--tr-ease); }
	.chev[data-open='true'] { transform: rotate(180deg); }
	.details { padding: var(--tr-space-2) var(--tr-space-3) var(--tr-space-3); border-top: 1px solid var(--tr-outline-variant); overflow-x: auto; overflow-wrap: anywhere; }
</style>
