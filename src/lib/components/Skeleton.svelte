<script lang="ts">
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	let {
		variant = 'text',
		lines = 1,
		width,
		height,
		rows,
		cols,
		label = 'Loading'
	}: {
		/** `text`, `rect` and `circle` are single bars; `table`, `tree`, `card` and `header` are layout presets sized from the density tokens. */
		variant?: 'text' | 'rect' | 'circle' | 'table' | 'tree' | 'card' | 'header';
		lines?: number;
		width?: string | number;
		height?: string | number;
		/** Preset rows: table body rows (default 5), tree rows (6) or card text lines (3). */
		rows?: number;
		/** Table columns (default 4). */
		cols?: number;
		/** Visually hidden text announced to assistive tech while loading. */
		label?: string;
	} = $props();
	const px = (v?: string | number) => (typeof v === 'number' ? `${v}px` : v);
	const count = (n: number | undefined, d: number) => Math.max(1, Math.floor(n ?? d));
	const preset = $derived(['table', 'tree', 'card', 'header'].includes(variant));
	const nRows = $derived(count(rows, variant === 'tree' ? 6 : variant === 'card' ? 3 : 5));
	const nCols = $derived(count(cols, 4));
	// Tree depth cycles so the indent reads like a real outline; 18px per level matches Tree.
	const depths = [0, 1, 2, 2, 1, 0, 1, 2];
	const barW = (r: number, c: number) => `${55 + ((r * 7 + c * 13) % 5) * 9}%`;
	const treeW = (r: number) => `${40 + ((r * 11) % 4) * 14}%`;
	const uid = $props.id();
	/** The first-paint widths and heights, by position (the markup carries no style attribute). */
	const ssrRules = (): Record<string, Record<string, string | undefined>> => {
		const o: Record<string, Record<string, string | undefined>> = { '': { width: preset && variant !== 'header' ? px(width) : undefined } };
		const wrap = ' .sk-wrap';
		if (variant === 'table') {
			const cols = { 'grid-template-columns': `repeat(${nCols}, minmax(0, 1fr))` };
			o[`${wrap} > .row:nth-child(1)`] = cols;
			for (let c = 0; c < nCols; c++) o[`${wrap} > .row:nth-child(1) > .sk:nth-child(${c + 1})`] = { width: `${45 + (c % 3) * 10}%` };
			for (let r = 0; r < nRows; r++) {
				o[`${wrap} > .row:nth-child(${r + 2})`] = cols;
				for (let c = 0; c < nCols; c++) o[`${wrap} > .row:nth-child(${r + 2}) > .sk:nth-child(${c + 1})`] = { width: barW(r, c) };
			}
		} else if (variant === 'tree') {
			for (let r = 0; r < nRows; r++) {
				o[`${wrap} > .trow:nth-child(${r + 1})`] = { 'padding-left': `${depths[r % depths.length] * 18}px` };
				o[`${wrap} > .trow:nth-child(${r + 1}) > .sk:nth-child(2)`] = { width: treeW(r) };
			}
		} else if (variant === 'card') {
			o[`${wrap} > .sk`] = { height: px(height) };
			o[` .card-body > .sk:nth-child(${nRows + 1})`] = { width: '60%' };
		} else if (variant === 'header') {
			o[' .hd-text > .sk:nth-child(1)'] = { width: '40%' };
			o[' .hd-text > .sk:nth-child(2)'] = { width: '65%' };
		} else {
			const n = variant === 'text' ? lines : 1;
			for (let i = 0; i < n; i++) o[`${wrap} > .sk:nth-child(${i + 1})`] = { width: px(width) ?? (variant === 'text' && lines > 1 && i === lines - 1 ? '60%' : undefined), height: px(height) };
		}
		return o;
	};
</script>

<SsrStyle {uid} rules={ssrRules()} />
<span class="sk-root" role="status" aria-busy="true" data-sv={uid} {@attach cssvars(() => ({ 'width': preset && variant !== 'header' ? px(width) : undefined }))}>
	<span class="vh">{label}</span>
	<span class="sk-wrap" data-variant={preset ? variant : undefined} aria-hidden="true">
		{#if variant === 'table'}
			<span class="row head" {@attach cssvars(() => ({ 'grid-template-columns': `repeat(${nCols}, minmax(0, 1fr))` }))}>
				{#each Array.from({ length: nCols }) as _, c}<span class="sk" data-variant="text" {@attach cssvars(() => ({ 'width': `${45 + (c % 3) * 10}%` }))}></span>{/each}
			</span>
			{#each Array.from({ length: nRows }) as _, r}
				<span class="row" {@attach cssvars(() => ({ 'grid-template-columns': `repeat(${nCols}, minmax(0, 1fr))` }))}>
					{#each Array.from({ length: nCols }) as _, c}<span class="sk" data-variant="text" {@attach cssvars(() => ({ 'width': barW(r, c) }))}></span>{/each}
				</span>
			{/each}
		{:else if variant === 'tree'}
			{#each Array.from({ length: nRows }) as _, r}
				<span class="trow" {@attach cssvars(() => ({ 'padding-left': `${depths[r % depths.length] * 18}px` }))}>
					<span class="sk" data-variant="icon"></span>
					<span class="sk" data-variant="text" {@attach cssvars(() => ({ 'width': treeW(r) }))}></span>
				</span>
			{/each}
		{:else if variant === 'card'}
			<span class="sk" data-variant="rect" {@attach cssvars(() => ({ 'height': px(height) }))}></span>
			<span class="card-body">
				<span class="sk" data-variant="title"></span>
				{#each Array.from({ length: nRows }) as _, i}<span class="sk" data-variant="text" {@attach cssvars(() => ({ 'width': i === nRows - 1 ? '60%' : undefined }))}></span>{/each}
			</span>
		{:else if variant === 'header'}
			<span class="hd">
				<span class="hd-text">
					<span class="sk" data-variant="title" {@attach cssvars(() => ({ 'width': `40%` }))}></span>
					<span class="sk" data-variant="text" {@attach cssvars(() => ({ 'width': `65%` }))}></span>
				</span>
				<span class="hd-actions">
					<span class="sk" data-variant="action"></span>
					<span class="sk" data-variant="action"></span>
				</span>
			</span>
		{:else}
			{#each Array.from({ length: variant === 'text' ? lines : 1 }) as _, i}
				<span class="sk" data-variant={variant} {@attach cssvars(() => ({ 'width': px(width) ?? (variant === 'text' && lines > 1 && i === lines - 1 ? '60%' : undefined) }))} {@attach cssvars(() => ({ 'height': px(height) }))}></span>
			{/each}
		{/if}
	</span>
</span>

<style>
	.sk-root { display: block; }
	.vh { position: absolute; top: 0; left: 0; width: 1px; height: 1px; margin: 0; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
	.sk-wrap { display: flex; flex-direction: column; gap: 8px; }
	.sk-wrap[data-variant='table'], .sk-wrap[data-variant='tree'] { gap: 0; }
	.sk { display: block; background: linear-gradient(90deg, var(--tr-surface-container-high) 25%, var(--tr-surface-container-highest) 50%, var(--tr-surface-container-high) 75%); background-size: 200% 100%; animation: shimmer 1.4s linear infinite; border-radius: var(--tr-radius-sm); }
	.sk[data-variant='text'] { height: 12px; }
	.sk[data-variant='rect'] { height: 80px; border-radius: var(--tr-radius-md); }
	.sk[data-variant='circle'] { width: 40px; height: 40px; border-radius: 50%; }
	.sk[data-variant='title'] { height: 20px; }
	.sk[data-variant='icon'] { flex: none; width: var(--tr-icon-sm); height: var(--tr-icon-sm); }
	.sk[data-variant='action'] { width: calc(var(--tr-control-h) * 2.5); height: var(--tr-control-h); }
	.row { display: grid; align-items: center; column-gap: var(--tr-space-3); height: var(--tr-row-h); padding: 0 var(--tr-space-3); border-bottom: 1px solid var(--tr-outline-variant); }
	.row.head { height: var(--tr-row-h-head); }
	.trow { display: flex; align-items: center; gap: var(--tr-space-2); height: var(--tr-tree-row-h); }
	.card-body { display: flex; flex-direction: column; gap: var(--tr-space-2); }
	.hd { display: flex; align-items: center; justify-content: space-between; gap: var(--tr-space-4); }
	.hd-text { display: flex; flex-direction: column; gap: var(--tr-space-2); flex: 1; min-width: 0; }
	.hd-actions { display: flex; gap: var(--tr-gap); flex: none; }
	@keyframes shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
	@keyframes sk-pulse { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }
	/* the shimmer sweeps across the block (travel): a plain opacity pulse keeps the loading cue */
	@media (prefers-reduced-motion: reduce) { .sk { animation: sk-pulse 1.6s ease-in-out infinite; } }
</style>
