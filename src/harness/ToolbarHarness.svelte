<script lang="ts">
	import { Button, Input, SegmentedControl, Select, Toolbar, ToolbarSeparator } from '#lib';
	import { fn } from './kit';

	let { orientation = 'horizontal', overflow = 'wrap', many = false, disabledItem = false, input = false, segmented = false }: { orientation?: 'horizontal' | 'vertical'; overflow?: 'wrap' | 'scroll' | 'menu'; many?: boolean; disabledItem?: boolean; input?: boolean; segmented?: boolean } = $props();
	let bold = $state(false);
	let extra = $state(['Undo', 'Redo']);
	const click = fn('click');
	let view = $state('a');
	let text = $state('hello');
	let size = $state<string>('m');
</script>

<button type="button">Before</button>
<Toolbar label="Formatting" {orientation} {overflow} moreLabel="More actions">
	<Button variant="minimal" onclick={() => click('cut')}>Cut</Button>
	<Button variant="minimal" disabled={disabledItem} onclick={() => click('copy')}>Copy</Button>
	<ToolbarSeparator />
	{#if segmented}
		<SegmentedControl label="View" bind:value={view} options={[{ value: 'a', label: 'Edit' }, { value: 'b', label: 'Preview' }]} />
	{/if}
	<Select ariaLabel="Size" bind:value={size} searchable={false} options={[{ value: 's', label: 'Small' }, { value: 'm', label: 'Medium' }]} />
	{#if input}<Input aria-label="Find" bind:value={text} />{/if}
	<Button variant="minimal" onclick={() => click('paste')}>Paste</Button>
	{#if many}
		<ToolbarSeparator />
		<Button variant="minimal" icon="cog" aria-label="Bold" data-menu-label="Toggle bold" pressed={bold} onclick={() => { bold = !bold; click('bold'); }} />
		<Button variant="minimal" disabled data-testid="dis">Locked</Button>
		{#each extra as e (e)}<Button variant="minimal" onclick={() => click(e.toLowerCase())}>{e}</Button>{/each}
		<span data-menu-label="Wrapped action"><Button variant="minimal" onclick={() => click('wrapped')}>Wrap</Button></span>
		<Button variant="minimal" data-menu-pin onclick={() => click('pinned')}>Pinned</Button>
		<Button variant="minimal" onclick={() => (extra = [...extra, 'Added'])} data-testid="add">Add</Button>
	{/if}
</Toolbar>
<button type="button">After</button>
