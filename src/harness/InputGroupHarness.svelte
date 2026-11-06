<script lang="ts">
	import {
		InputGroup, InputAddon, Input, NumberInput, Select, Combobox, MultiSelect, TagInput, Textarea, DatePicker, DateRangePicker, TimePicker,
		DateTimePicker, DurationInput, ColorPicker, SegmentedControl, Button, SplitButton, MenuButton
	} from '#lib';

	let {
		kind = 'input-button', label, hint, error, size = 'md', vertical = false, disabled = false
	}: { kind?: string; label?: string; hint?: string; error?: string; size?: 'sm' | 'md' | 'lg'; vertical?: boolean; disabled?: boolean } = $props();

	const opts = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Bravo' }, { value: 'c', label: 'Charlie' }];
	let text = $state('');
	let n = $state<number | null>(3);
	let sel = $state<string>('a');
	let multi = $state<string[]>([]);
	let tags = $state<string[]>(['x']);
	let d = $state<string>();
	let d2 = $state({});
	let t1 = $state<string>('09:00');
	let t2 = $state<string>('17:00');
	let dt = $state<string>();
	let dur = $state<number | null>(5400);
	let col = $state('#1f5fbf');
	let seg = $state('b');
	const menu = [{ label: 'One', onselect: () => {} }, { label: 'Two', onselect: () => {} }];
</script>

<InputGroup {label} {hint} {error} {size} {vertical} {disabled}>
	{#if kind === 'input-button'}
		<Input aria-label="Query" placeholder="Search…" icon="search" bind:value={text} />
		<Button>Go</Button>
	{:else if kind === 'addon-input-addon'}
		<InputAddon>https://</InputAddon>
		<Input aria-label="Host" placeholder="example" bind:value={text} />
		<InputAddon>.com</InputAddon>
	{:else if kind === 'select-input'}
		<div style="width: 140px"><Select ariaLabel="Scheme" options={opts} bind:value={sel} searchable={false} /></div>
		<Input aria-label="Value" bind:value={text} />
	{:else if kind === 'number-select'}
		<NumberInput ariaLabel="Amount" bind:value={n} min={0} />
		<div style="width: 120px"><Select ariaLabel="Unit" options={opts} bind:value={sel} searchable={false} /></div>
	{:else if kind === 'combobox-button'}
		<Combobox ariaLabel="Choice" options={opts} bind:value={sel} />
		<Button variant="outlined" intent="neutral" icon="plus" aria-label="Add" />
	{:else if kind === 'multiselect-button'}
		<MultiSelect ariaLabel="Tags" options={opts} bind:value={multi} />
		<Button variant="tonal">Apply</Button>
	{:else if kind === 'taginput-button'}
		<TagInput ariaLabel="Labels" bind:value={tags} />
		<Button variant="outlined" intent="neutral">Clear</Button>
	{:else if kind === 'date-time'}
		<DatePicker ariaLabel="Date" bind:value={d} />
		<div style="width: 140px"><TimePicker ariaLabel="Time" bind:value={t1} /></div>
	{:else if kind === 'daterange-button'}
		<DateRangePicker bind:value={d2} />
		<Button variant="outlined" intent="neutral" icon="refresh" aria-label="Reset" />
	{:else if kind === 'time-time'}
		<TimePicker ariaLabel="From" bind:value={t1} />
		<InputAddon>to</InputAddon>
		<TimePicker ariaLabel="To" bind:value={t2} />
	{:else if kind === 'datetime'}
		<DateTimePicker ariaLabelPrefix="When" bind:value={dt} />
	{:else if kind === 'duration-menu'}
		<DurationInput ariaLabel="Timeout" bind:value={dur} />
		<MenuButton label="Presets" items={menu} variant="outlined" />
	{:else if kind === 'color-input'}
		<div style="width: 150px"><ColorPicker ariaLabel="Color" bind:value={col} /></div>
		<Input aria-label="Name" placeholder="Color name" bind:value={text} />
	{:else if kind === 'split-input'}
		<Input aria-label="Command" bind:value={text} />
		<SplitButton label="Run" items={menu} variant="filled" />
	{:else if kind === 'segmented-input'}
		<SegmentedControl label="Mode" bind:value={seg} options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} />
		<Input aria-label="Value" bind:value={text} />
	{:else if kind === 'textarea-button'}
		<Textarea aria-label="Message" rows={2} bind:value={text} />
		<Button>Send</Button>
	{:else}
		<Button variant="outlined" intent="neutral">One</Button>
		<Button variant="outlined" intent="neutral">Two</Button>
		<Button variant="outlined" intent="neutral">Three</Button>
	{/if}
</InputGroup>
