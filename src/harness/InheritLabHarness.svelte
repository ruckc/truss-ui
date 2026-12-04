<script lang="ts">
	import { Button, ConfirmPopover, Popover, Tooltip, MenuButton, Combobox, DatePicker, ContextMenu, type ConfirmTriggerProps } from '#lib';

	/** #348: each top-layer surface's trigger sits inside a cell that sets every inheritable text style a surface must not pick up. */
	let { comp = 'Popover' }: { comp?: string } = $props();
	const LONG = 'This is a deliberately long message that has to wrap inside the surface instead of running out of its box';
	const options = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Bravo' }];
	const items = [{ label: 'One', onselect: () => {} }, { label: 'Two', onselect: () => {} }];
	let open = $state(false);
	let anchor = $state<HTMLElement>();
	let v = $state<string>();
	let d = $state<string>();
</script>

<div style="width: 600px; padding: 20px 0">
	<div data-testid="cell" style="white-space: nowrap; text-align: right; text-transform: uppercase; letter-spacing: 4px; word-spacing: 6px; text-indent: 12px; font-weight: 700; font-style: italic; font-variant: small-caps; text-shadow: 1px 1px 2px red; cursor: crosshair">
		{#if comp === 'Popover'}
			<button type="button" bind:this={anchor} onclick={() => (open = !open)}>Toggle</button>
			<Popover bind:open {anchor}><p data-testid="body" style="margin: 0; padding: 8px; width: 240px">{LONG}</p></Popover>
		{:else if comp === 'ConfirmPopover'}
			<ConfirmPopover message={LONG} confirmLabel="Delete">
				{#snippet trigger(p: ConfirmTriggerProps)}<Button {...p}>Remove</Button>{/snippet}
			</ConfirmPopover>
		{:else if comp === 'Tooltip'}
			<Tooltip text={LONG} delay={0}><button type="button">Hover me</button></Tooltip>
		{:else if comp === 'MenuButton'}
			<MenuButton label="Actions" {items} />
		{:else if comp === 'Combobox'}
			<Combobox label="Person" {options} bind:value={v} />
		{:else if comp === 'DatePicker'}
			<DatePicker label="Due" bind:value={d} />
		{:else if comp === 'ContextMenu'}
			<ContextMenu {items}><button type="button" data-testid="ctx">Right-click</button></ContextMenu>
		{/if}
	</div>
</div>
