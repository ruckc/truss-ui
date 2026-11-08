<script lang="ts">
	import { FloatingPanel, Popover, Select, MenuButton } from '#lib';

	let {
		count = 1,
		open = $bindable(true),
		withActions = false,
		title = true,
		controls = 0,
		canvasHeight = 400,
		nested = false,
		...rest
	}: { count?: number; open?: boolean; withActions?: boolean; title?: boolean; controls?: number; canvasHeight?: number; nested?: boolean; [k: string]: any } = $props();
	let others = $state<boolean[]>([]);
	let pop = $state(false);
	let popAnchor = $state<HTMLElement>();
	let picked = $state('');
	const options = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }];
</script>

{#snippet act()}<button type="button" aria-label="Act">+</button>{/snippet}

<!-- the full-bleed canvas the panels float over -->
<div data-testid="canvas" style="position:relative;width:600px;height:{canvasHeight}px;background:var(--tr-surface-container-lowest, var(--tr-surface));">
	<input data-testid="outside" aria-label="Outside" style="position:absolute;left:50%;top:50%;width:80px" />
	{#each Array.from({ length: count }, (_, i) => i) as i (i)}
		<FloatingPanel
			data-testid="fp-{i}" title={title ? `Panel ${i + 1}` : undefined} label="Floating {i + 1}"
			bind:open={() => (i === 0 ? open : (others[i] ?? true)), (v) => (i === 0 ? (open = v) : (others[i] = v))}
			{...withActions ? { actions: act } : {}} {...rest}
		>
			<div style="height:{i === 0 ? 60 : 40}px"><button type="button" data-testid="fp-btn-{i}">Button {i}</button></div>
			{#each Array.from({ length: controls }, (_, k) => k) as k (k)}
				<div><input aria-label="Control {i}-{k}" data-testid="ctl-{i}-{k}" /></div>
			{/each}
			{#if nested && i === 0}
				<Select label="Pick" options={options} bind:value={picked} fieldAttrs={{ 'data-testid': 'sel-field' } as any} />
				<MenuButton label="Actions" items={[{ label: 'First', onselect: () => {} }]} />
				<button type="button" data-testid="open-pop" bind:this={popAnchor} onclick={() => (pop = !pop)}>Pop</button>
			{/if}
		</FloatingPanel>
	{/each}
	{#if nested}
		<!-- rendered outside the panel's DOM, owned by its button -->
		<Popover bind:open={pop} fixed anchor={popAnchor}>
			<div data-testid="outer-pop" style="padding:8px"><Select label="Inner" options={options} fieldAttrs={{ 'data-testid': 'inner-field' } as any} /></div>
		</Popover>
		<span data-testid="picked">{picked}</span>
	{/if}
</div>
