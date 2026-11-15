<script lang="ts">
	import { Timeline } from '@ruckc/truss-ui';

	const items = [
		{ id: 'a', time: '2026-11-14 10:02:11 UTC', title: 'Deployed', kind: 'success' as const },
		{ id: 'b', time: '2026-11-14 09:58:40 UTC', title: 'Build finished' },
		{ id: 'c', time: '2026-11-14 09:51:03 UTC', title: 'Pushed to main', kind: 'primary' as const }
	];
	const code = `<Timeline {items} timeWidth="auto" />   <!-- as wide as the widest timestamp (at most half the width) -->
<Timeline {items} timeWidth="8rem" />   <!-- any CSS length; a number is px -->
<!-- or one default for the app: --tr-timeline-time-width: 8rem -->`;
</script>

<h2>Recipe: timestamps that do not wrap</h2>
<p>
	The time column is 96px by default, so a long timestamp wraps. <code>timeWidth</code> takes a CSS length or a number of px, or <code>"auto"</code> to size the column to the widest
	timestamp (every row shares it, capped at half the width). The connector line sits under the markers, so it follows the column. On phones the time moves under the title.
</p>
<div class="demo"><Timeline {items} timeWidth="auto" /></div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
