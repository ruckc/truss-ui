<script lang="ts">
	import { Card, Scroller, Drawer, Dialog, Select, SplitButton, ColorPicker, Combobox, MultiSelect, DatePicker, DateRangePicker, DateTimeRangePicker, TimePicker, DurationInput, MenuButton, DataTable } from '#lib';

	/** Each popover-owning component inside a clipping host (a short Card, a Scroller, a docked Drawer, a Dialog), to prove none of them clip it. */
	let { host = 'card', comp = 'Select', pad = 0, hostH = 100 }: { host?: 'card' | 'scroller' | 'drawer' | 'dialog' | 'bare' | 'scrollbox'; comp?: string; pad?: number; hostH?: number } = $props();

	const options = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: `v${n}`, label: `Option ${n}` }));
	const items = [{ label: 'One', onselect: () => {} }, { label: 'Two', onselect: () => {} }, { label: 'Three', onselect: () => {} }];
	const columns: { key: 'a' | 'b'; header: string }[] = [{ key: 'a', header: 'A' }, { key: 'b', header: 'B' }];
	const rows = [{ a: 1, b: 2 }];
	let sel = $state<string>();
	let multi = $state<string[]>([]);
	let combo = $state<string>();
	let color = $state('#336699');
	let date = $state<string>();
	let range = $state<any>();
	let dtr = $state<any>();
	let time = $state<string>();
	let dur = $state<number>();
	let open = $state(true);
</script>

{#snippet field()}
	{#if comp === 'Select'}<Select label="Type" {options} bind:value={sel} />
	{:else if comp === 'SplitButton'}<SplitButton label="Run" {items} />
	{:else if comp === 'ColorPicker'}<ColorPicker label="Foreground" bind:value={color} />
	{:else if comp === 'Combobox'}<Combobox label="Person" {options} bind:value={combo} />
	{:else if comp === 'MultiSelect'}<MultiSelect label="Tags" {options} bind:value={multi} />
	{:else if comp === 'DatePicker'}<DatePicker label="Due" bind:value={date} />
	{:else if comp === 'DateRangePicker'}<DateRangePicker label="Period" />
	{:else if comp === 'DateTimeRangePicker'}<DateTimeRangePicker label="Window" />
	{:else if comp === 'TimePicker'}<TimePicker label="At" bind:value={time} />
	{:else if comp === 'DurationInput'}<DurationInput label="Timeout" />
	{:else if comp === 'MenuButton'}<MenuButton label="Actions" {items} />
	{:else if comp === 'DataTable'}<DataTable caption="T" {columns} {rows} rowKey={(r: any) => String(r.a)} columnMenu />
	{/if}
{/snippet}

<div style="padding-top: {pad}px; width: 480px">
	{#if host === 'card'}
		<Card padding="sm" style="height: {hostH}px" data-testid="host">{@render field()}</Card>
	{:else if host === 'scroller'}
		<Scroller label="Clip" data-testid="host" style="height: {hostH}px"><div style="width: 460px; flex: none">{@render field()}</div></Scroller>
	{:else if host === 'drawer'}
		<div style="display: flex; height: 360px; width: 460px; border: 1px solid gray" data-testid="host">
			<div style="flex: 1"></div>
			<Drawer bind:open modal={false} title="Docked" position="right" width="440px">{@render field()}</Drawer>
		</div>
	{:else if host === 'dialog'}
		<Dialog bind:open title="Dialog">{@render field()}</Dialog>
	{:else if host === 'scrollbox'}
		<div data-testid="host" style="height: {hostH}px; overflow: auto"><div style="height: 60px"></div>{@render field()}<div style="height: 600px"></div></div>
	{:else}
		<div data-testid="host" style="height: {hostH}px">{@render field()}</div>
	{/if}
</div>
