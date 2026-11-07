<script lang="ts">
	import { Button, Input, SegmentedControl, Select, Toolbar, ToolbarSeparator } from '#lib';
	import { fn } from './kit';

	let { orientation = 'horizontal', disabledItem = false, input = false, segmented = false }: { orientation?: 'horizontal' | 'vertical'; disabledItem?: boolean; input?: boolean; segmented?: boolean } = $props();
	const click = fn('click');
	let view = $state('a');
	let text = $state('hello');
	let size = $state<string>('m');
</script>

<button type="button">Before</button>
<Toolbar label="Formatting" {orientation}>
	<Button variant="minimal" onclick={() => click('cut')}>Cut</Button>
	<Button variant="minimal" disabled={disabledItem} onclick={() => click('copy')}>Copy</Button>
	<ToolbarSeparator />
	{#if segmented}
		<SegmentedControl label="View" bind:value={view} options={[{ value: 'a', label: 'Edit' }, { value: 'b', label: 'Preview' }]} />
	{/if}
	<Select ariaLabel="Size" bind:value={size} searchable={false} options={[{ value: 's', label: 'Small' }, { value: 'm', label: 'Medium' }]} />
	{#if input}<Input aria-label="Find" bind:value={text} />{/if}
	<Button variant="minimal" onclick={() => click('paste')}>Paste</Button>
</Toolbar>
<button type="button">After</button>
