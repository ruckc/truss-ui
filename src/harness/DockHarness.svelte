<script lang="ts">
	import { DockWorkspace, Page, type DockChange, type DockLayout, type DockTab, type DockWorkspaceLabels } from '#lib';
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
		height = 420
	}: {
		layout?: DockLayout;
		tabs: Record<string, DockTab>;
		controlled?: boolean;
		/** Controlled by a parent that ignores `onchange` (the layout never changes). */
		frozen?: boolean;
		onchange?: (l: DockLayout, c: DockChange) => void;
		onclose?: (id: string) => boolean | void;
		minSize?: number;
		migrate?: (saved: unknown) => unknown;
		labels?: Partial<DockWorkspaceLabels>;
		/** Each tab's content is a Page (its narrow padding follows the panel's width, #456). */
		page?: boolean;
		height?: 240 | 420;
	} = $props();
</script>

{#snippet content(id: string, state: { active: boolean; visible: boolean; size: { width: number; height: number } })}
	{#if page}
		<Page title={tabs[id]?.title ?? id} level={2} bodyAttrs={{ 'data-testid': `page-${id}` }}><DockProbe {id} {state} /></Page>
	{:else}
		<DockProbe {id} {state} />
	{/if}
{/snippet}

<div class="frame" data-h={height} data-testid="frame">
	{#if frozen}
		<DockWorkspace value={layout} {tabs} {content} {minSize} {migrate} {labels} {onclose} {onchange} data-testid="dock" />
	{:else if controlled}
		<DockWorkspace value={layout} {tabs} {content} {minSize} {migrate} {labels} {onclose} onchange={(l, c) => { layout = l; onchange?.(l, c); }} data-testid="dock" />
	{:else}
		<DockWorkspace bind:layout {tabs} {content} {minSize} {migrate} {labels} {onclose} {onchange} data-testid="dock" />
	{/if}
</div>

<style>
	.frame { width: 100%; height: 420px; }
	.frame[data-h='240'] { height: 240px; }
</style>
