<script lang="ts">
	import { Badge, Cluster, statusIntents } from '@ruckc/truss-ui';

	const words = Object.keys(statusIntents);
	const code = `<Badge status="failed" />          <!-- danger, with the dot, label "failed" -->
<Badge status="running">Deploying</Badge>  <!-- primary, your own label -->
<Badge status="paused" statusMap={{ ...statusIntents, paused: 'warning' }} />`;
</script>

<h2>Recipe: status words</h2>
<p>
	<code>status</code> maps a lifecycle word to an intent (case-insensitive; <code>neutral</code> when unknown), shows the dot and uses the word as the label unless you pass children.
	An explicit <code>intent</code> wins. <code>statusMap</code> replaces the built-in <code>statusIntents</code> map: spread it to extend it.
</p>
<div class="demo">
	<Cluster gap={2}>{#each words as w}<Badge status={w} />{/each}</Cluster>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
