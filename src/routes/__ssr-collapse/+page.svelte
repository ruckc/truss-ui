<script lang="ts">
	// Test-only page (see tests/collapse-ssr-247.spec.ts): server-rendered components whose collapse rules are generated media rules, to check the first paint at a phone width.
	import { onMount } from 'svelte';
	import { CommandPaletteTrigger, Button, Tabs, SplitPane } from '#lib';
	onMount(() => (document.documentElement.dataset.hydrated = 'true'));
</script>

{#snippet a()}<div>First pane</div>{/snippet}
{#snippet b()}<div>Second pane</div>{/snippet}
<div style="margin-inline-start:200px"><CommandPaletteTrigger data-testid="cpt" /></div>
<div><Button icon="search" collapseLabelBelow data-testid="btn">Find</Button></div>
<Tabs tabs={[{ id: 'a', label: 'Alpha', icon: 'home' }, { id: 'b', label: 'Beta', icon: 'search' }]} collapseLabelBelow />
<div style="height:300px"><SplitPane narrow="second" breakpoint={639} first={a} second={b} /></div>
