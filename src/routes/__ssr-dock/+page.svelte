<script lang="ts">
	import { DockWorkspace, Page } from '@ruckc/truss-ui';
	import type { DockLayout } from '@ruckc/truss-ui';

	// #456: DockWorkspace rendered on the server (tests-ssr/dock.test.mjs), with a Page inside a panel
	let layout = $state<DockLayout>({
		version: 1,
		root: { type: 'split', id: 's1', dir: 'row', sizes: [50, 50], children: [{ type: 'group', id: 'g1', tabs: ['a', 'ghost'], active: 'a' }, { type: 'group', id: 'g2', tabs: ['c'], active: 'c' }] },
		active: 'a'
	});
	const tabs = { a: { title: 'Editor' }, c: { title: 'Console' } };
</script>

<div class="frame">
	<DockWorkspace bind:layout {tabs}>
		{#snippet content(id)}
			<Page title={tabs[id as 'a' | 'c'].title} level={2}>Body of {id}</Page>
		{/snippet}
	</DockWorkspace>
	<Page title="Outside" level={2}>Outside</Page>
</div>

<style>
	.frame { height: 400px; }
</style>
