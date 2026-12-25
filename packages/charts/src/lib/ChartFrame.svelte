<script module lang="ts">
	/** The three words the frame shows around every chart. Each chart carries them under the same keys in its own labels and passes them in. */
	export type ChartFrameLabels = {
		/** Table-view toggle while the table is shown: back to the chart. */
		chart: string;
		/** Table-view toggle while the chart is shown. */
		table: string;
		/** Accessible name of the legend list. */
		legend: string;
	};
	/** English defaults, spread into each chart's own defaults. */
	export const FRAME_DEFAULTS: ChartFrameLabels = { chart: 'Chart', table: 'Table', legend: 'Legend' };
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cssvars } from './cssvars.js';
	import { scrollFocus } from './scrollfocus.js';
	import SsrStyle from './SsrStyle.svelte';
	const uid = $props.id();
	import { safeColor } from '@ruckc/truss-ui';
	import type { LegendItem } from './types.js';

	let {
		title,
		subtitle,
		items = [],
		ontoggle,
		plot,
		table,
		labels
	}: {
		title?: string;
		subtitle?: string;
		/** Legend is shown for 2+ items; clicking toggles visibility. */
		items?: LegendItem[];
		ontoggle?: (name: string) => void;
		/** The plot, given its width and the frame's id (a chart can build element ids from it without taking an id of its own, which would change its server markup). */
		plot: Snippet<[width: number, uid: string]>;
		/** Table alternative — every value reachable without hover. */
		table: Snippet;
		/** The frame's own texts, resolved by the chart that renders it. */
		labels: ChartFrameLabels;
	} = $props();

	let width = $state(640);
	let showTable = $state(false);
</script>

<figure class="rdc">
	<figcaption>
		<div>
			{#if title}<div class="title">{title}</div>{/if}
			{#if subtitle}<div class="sub">{subtitle}</div>{/if}
		</div>
		<button type="button" class="tv" aria-pressed={showTable} onclick={() => (showTable = !showTable)}>
			{showTable ? labels.chart : labels.table}
		</button>
	</figcaption>

	{#if items.length > 1}
		<SsrStyle {uid} rules={Object.fromEntries(items.flatMap((it, k) => (safeColor(it.color) ? [[` li:nth-child(${k + 1}) .key`, `background:${it.color}`] as const] : [])))} />
		<ul class="legend" data-sv={uid} aria-label={labels.legend}>
			{#each items as it (it.name)}
				<li>
					<button type="button" aria-pressed={!it.hidden} onclick={() => ontoggle?.(it.name)}>
						<span class="key" {@attach cssvars(() => ({ background: it.color }))}></span>{it.name}
					</button>
				</li>
			{/each}
		</ul>
	{/if}

	<div class="body" bind:clientWidth={width}>
		{#if showTable}<div class="tbl" {@attach scrollFocus(() => ({ label: labels.table }))}>{@render table()}</div>{:else}{@render plot(width, uid)}{/if}
	</div>
</figure>

<style>
	.rdc { margin: 0; padding: 12px 12px 8px; background: var(--tr-card-bg, var(--tr-surface-container-low)); border: 1px solid var(--tr-card-border-color, var(--tr-outline-variant)); border-radius: var(--tr-radius-card, var(--tr-radius-md)); box-shadow: var(--tr-card-shadow, none); color: var(--tr-on-surface); font-family: var(--tr-font-sans); }
	figcaption { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin-bottom: 6px; }
	.title { font-weight: 700; }
	.sub { font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
	.tv { height: 24px; padding: 0 10px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface-variant); font: 600 var(--tr-text-sm) var(--tr-font-sans); cursor: pointer; }
	.tv:hover { background: var(--tr-surface-container-high); }
	.tv:focus-visible, .legend button:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.legend { display: flex; flex-wrap: wrap; gap: var(--tr-chart-legend-gap, 4px 12px); margin: 0 0 6px; padding: 0; list-style: none; }
	/* the legend buttons: plain text in classic, pills (radius, fill, height, padding) in a theme that sets the hooks */
	.legend button { display: inline-flex; align-items: center; gap: 6px; height: var(--tr-chart-legend-height, auto); padding: var(--tr-chart-legend-padding, 2px 4px); border: 0; border-radius: var(--tr-chart-legend-radius, var(--tr-radius-sm)); background: var(--tr-chart-legend-bg, none); color: var(--tr-chart-legend-color, var(--tr-on-surface-variant)); font: var(--tr-chart-legend-weight, normal) var(--tr-text-sm) var(--tr-font-sans); cursor: pointer; }
	.legend button:hover { background: var(--tr-chart-legend-bg-hover, var(--tr-chart-legend-bg, none)); }
	.legend button[aria-pressed='false'] { opacity: 0.45; text-decoration: line-through; }
	.key { width: var(--tr-chart-key-width, 10px); height: var(--tr-chart-key-height, 10px); border-radius: var(--tr-chart-key-radius, 2px); }
	.body { position: relative; }
	.tbl { max-height: 320px; overflow: auto; }
	.tbl:focus-visible { outline: none; box-shadow: inset var(--tr-focus-ring); }
	.tbl :global(table) { width: 100%; border-collapse: collapse; font-size: var(--tr-text-sm); font-variant-numeric: tabular-nums; }
	.tbl :global(th), .tbl :global(td) { padding: 4px 8px; text-align: right; border-bottom: 1px solid var(--tr-outline-variant); }
	.tbl :global(th:first-child), .tbl :global(td:first-child) { text-align: left; }
	.tbl :global(button.act) { padding: 0; border: 0; border-radius: var(--tr-radius-sm); background: none; color: inherit; font: inherit; font-variant-numeric: inherit; cursor: pointer; text-decoration: underline dotted; text-underline-offset: 3px; }
	.tbl :global(button.act:hover) { color: var(--tr-primary); }
	.tbl :global(button.act:focus-visible) { outline: none; box-shadow: var(--tr-focus-ring); }
	.tbl :global(th) { position: sticky; top: 0; background: var(--tr-surface-container); color: var(--tr-on-surface-variant); }
</style>
