<script lang="ts">
	// Test-only page (see tests/splitpane-narrow-fill-227.spec.ts): a server-rendered SplitPane with narrow="second", to check the generated media rule without JavaScript.
	import { SplitPane } from '#lib';
</script>

{#snippet a()}<div>First pane</div>{/snippet}
{#snippet b()}<div>Second pane</div>{/snippet}
<div style="height:500px"><SplitPane narrow="second" first={a} second={b} /></div>
