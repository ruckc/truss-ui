<script lang="ts">
	import { Avatar, FloatingPanel, Popover, Select, MenuButton } from '#lib';

	let {
		count = 1,
		open = $bindable(true),
		withActions = false,
		title = true,
		controls = 0,
		canvasHeight = 400,
		nested = false,
		pillFirst = false,
		pillButtons = 1,
		dir,
		avatar,
		bareFirst = false,
		...rest
	}: {
		count?: number; open?: boolean; withActions?: boolean; title?: boolean; controls?: number; canvasHeight?: number; nested?: boolean;
		/** #438: the first panel is a narrow pill holding one 32px round button (the others keep `rest.shape`). */
		pillFirst?: boolean;
		/** How many 32px buttons a pill holds. */
		pillButtons?: number;
		/** Text direction of the canvas. */
		dir?: 'ltr' | 'rtl';
		/** #441: a pill holds a 32px Avatar (`plain`) or an account MenuButton whose trigger is that Avatar (`menu`) instead of its round buttons. */
		avatar?: 'plain' | 'menu';
		/** #441: only the first panel has `surface="bare"`. */
		bareFirst?: boolean;
		[k: string]: any;
	} = $props();
	const isPill = (i: number) => (pillFirst && i === 0) || (rest.shape === 'pill' && !(pillFirst && i > 0));
	let others = $state<boolean[]>([]);
	let pop = $state(false);
	let popAnchor = $state<HTMLElement>();
	let picked = $state('');
	const options = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }];
</script>

{#snippet act()}<button type="button" aria-label="Act">+</button>{/snippet}

<!-- the full-bleed canvas the panels float over -->
<div data-testid="canvas" {dir} style="position:relative;width:600px;height:{canvasHeight}px;background:var(--tr-surface-container-lowest, var(--tr-surface));">
	<input data-testid="outside" aria-label="Outside" style="position:absolute;left:50%;top:50%;width:80px" />
	{#each Array.from({ length: count }, (_, i) => i) as i (i)}
		<FloatingPanel
			data-testid="fp-{i}" title={title ? `Panel ${i + 1}` : undefined} label="Floating {i + 1}"
			bind:open={() => (i === 0 ? open : (others[i] ?? true)), (v) => (i === 0 ? (open = v) : (others[i] = v))}
			{...withActions ? { actions: act } : {}} {...rest} {...pillFirst ? { shape: i === 0 ? 'pill' : 'card' } : {}} {...bareFirst && i === 0 ? { surface: 'bare' } : {}}
		>
			{#if isPill(i) && avatar === 'plain'}
				<Avatar name="Ada Lovelace" />
			{:else if isPill(i) && avatar === 'menu'}
				<MenuButton label="AL, Account: Ada Lovelace" align="end" items={[{ label: 'Profile', onselect: () => {} }]} data-testid="fp-mb-{i}">
					{#snippet trigger()}<Avatar name="Ada Lovelace" />{/snippet}
				</MenuButton>
			{:else if isPill(i)}
				<!-- a 32px round icon button, the size of an Avatar MenuButton -->
				{#each Array.from({ length: pillButtons }, (_, k) => k) as k (k)}
					<button type="button" data-testid={k ? 'fp-btn-' + i + '-' + k : 'fp-btn-' + i} aria-label={k ? 'Button ' + i + '-' + k : 'Button ' + i} style="display:block;flex:none;width:32px;height:32px;padding:0;border:0;border-radius:50%;background:var(--tr-primary-container);color:var(--tr-on-primary-container)">{i}</button>
				{/each}
			{:else}
				<div style="height:{i === 0 ? 60 : 40}px"><button type="button" data-testid="fp-btn-{i}">Button {i}</button></div>
			{/if}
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
