<script lang="ts">
	import { FloatingPanel } from '#lib';

	let { count = 1, open = $bindable(true), withActions = false, title = true, ...rest }: { count?: number; open?: boolean; withActions?: boolean; title?: boolean; [k: string]: any } = $props();
	let others = $state<boolean[]>([]);
</script>

{#snippet act()}<button type="button" aria-label="Act">+</button>{/snippet}

<!-- the full-bleed canvas the panels float over -->
<div data-testid="canvas" style="position:relative;width:600px;height:400px;background:var(--tr-surface-container-lowest, var(--tr-surface));">
	<input data-testid="outside" aria-label="Outside" style="position:absolute;left:50%;top:50%;width:80px" />
	{#each Array.from({ length: count }, (_, i) => i) as i (i)}
		<FloatingPanel
			data-testid="fp-{i}" title={title ? `Panel ${i + 1}` : undefined} label="Floating {i + 1}"
			bind:open={() => (i === 0 ? open : (others[i] ?? true)), (v) => (i === 0 ? (open = v) : (others[i] = v))}
			{...withActions ? { actions: act } : {}} {...rest}
		>
			<div style="height:{i === 0 ? 60 : 40}px"><button type="button" data-testid="fp-btn-{i}">Button {i}</button></div>
		</FloatingPanel>
	{/each}
</div>
