<script lang="ts">
	import { DockWorkspace, Page, type DockChange, type DockLayout, type DockTab, type DockWorkspaceLabels } from '#lib';
	import type { DockTarget } from '../lib/dock';
	import DockProbe from './DockProbe.svelte';

	// #456: DockWorkspace in a fixed-size frame, bound (or controlled with `value` + `onchange`), with counting tab content
	let {
		layout = $bindable(),
		tabs,
		controlled = false,
		frozen = false,
		onchange,
		onclose,
		minSize,
		migrate,
		labels,
		page = false,
		height = 420,
		collapseBelow = $bindable(),
		narrow = $bindable(false),
		collapsed = $bindable(false),
		oncollapse,
		actions = false,
		onadd,
		customEmpty = false,
		ondrop,
		accept,
		acceptInside = false
	}: {
		layout?: DockLayout;
		tabs: Record<string, DockTab>;
		controlled?: boolean;
		/** Controlled by a parent that ignores `onchange` (the layout never changes). */
		frozen?: boolean;
		onchange?: (l: DockLayout, c: DockChange) => void;
		onclose?: (ids: string[]) => boolean | void | Promise<boolean | void>;
		minSize?: number;
		migrate?: (saved: unknown) => unknown;
		labels?: Partial<DockWorkspaceLabels>;
		/** Each tab's content is a Page (its narrow padding follows the panel's width, #456). */
		page?: boolean;
		height?: 240 | 420;
		collapseBelow?: number;
		/** A 400px-wide frame (below the default collapse width). */
		narrow?: boolean;
		collapsed?: boolean;
		oncollapse?: (c: boolean) => void;
		/** A "+" in each group's strip (groupActions) that reports `add` with the group id. */
		actions?: boolean;
		onadd?: (group: string) => void;
		/** An `empty` snippet of our own. */
		customEmpty?: boolean;
		/** Outside drops: reports the dragged text/plain and the target. */
		ondrop?: (text: string, target: DockTarget) => void;
		/** Only drags carrying this type are taken (acceptDrop). */
		accept?: string;
		/** acceptDrop takes drags that start in a panel too. */
		acceptInside?: boolean;
	} = $props();
	let dock = $state<ReturnType<typeof DockWorkspace>>();
	// the instance, for the specs to call its focus()
	$effect(() => { (globalThis as Record<string, unknown>).__dock = dock; });
	const ondropitem = $derived(ondrop ? (d: DataTransfer, t: DockTarget) => ondrop(d.getData('text/plain'), t) : undefined);
	const acceptDrop = $derived(accept || acceptInside ? (types: readonly string[], from: { inside: boolean }) => (!accept || types.includes(accept)) && (!from.inside || acceptInside) : undefined);
</script>

{#snippet content(id: string, state: { active: boolean; visible: boolean; size: { width: number; height: number } })}
	{#if page}
		<Page title={tabs[id]?.title ?? id} level={2} bodyAttrs={{ 'data-testid': `page-${id}` }}><DockProbe {id} {state} /></Page>
	{:else}
		<DockProbe {id} {state} />
	{/if}
{/snippet}
{#snippet plus(group: string)}
	<button type="button" class="plus" aria-label={`New tab in ${group}`} data-testid={`add-${group}`} onclick={() => onadd?.(group)}>+</button>
{/snippet}
{#snippet nothing()}
	<p data-testid="custom-empty">Open a file to start</p>
{/snippet}

<div class="frame" data-h={height} data-narrow={narrow} data-testid="frame">
	{#if frozen}
		<DockWorkspace value={layout} {tabs} {content} bind:this={dock} bind:collapsed {oncollapse} groupActions={actions ? plus : undefined} empty={customEmpty ? nothing : undefined} {ondropitem} {acceptDrop} {minSize} {collapseBelow} {migrate} {labels} {onclose} {onchange} data-testid="dock" />
	{:else if controlled}
		<DockWorkspace value={layout} {tabs} {content} bind:this={dock} bind:collapsed {oncollapse} groupActions={actions ? plus : undefined} empty={customEmpty ? nothing : undefined} {ondropitem} {acceptDrop} {minSize} {collapseBelow} {migrate} {labels} {onclose} onchange={(l, c) => { layout = l; onchange?.(l, c); }} data-testid="dock" />
	{:else}
		<DockWorkspace bind:layout {tabs} {content} bind:this={dock} bind:collapsed {oncollapse} groupActions={actions ? plus : undefined} empty={customEmpty ? nothing : undefined} {ondropitem} {acceptDrop} {minSize} {collapseBelow} {migrate} {labels} {onclose} {onchange} data-testid="dock" />
	{/if}
</div>

<style>
	.frame { width: 100%; height: 420px; }
	.frame[data-h='240'] { height: 240px; }
	.frame[data-narrow='true'] { width: 400px; }
</style>
