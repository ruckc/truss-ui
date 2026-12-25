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
	const linked = items.map((it, i) => ({ ...it, href: i === 1 ? undefined : `?event=${it.id}` }));
	const linkCode = `<Timeline items={events.map((e) => ({ ...e, href: \`/notes/\${e.id}\` }))} />

<!-- custom title content (inside the link when the item has an href) -->
<Timeline {items}>
  {#snippet title(it)}{it.title} <Badge>{it.kind}</Badge>{/snippet}
</Timeline>`;
</script>

<h2>Recipe: timestamps that do not wrap</h2>
<p>
	The time column is 96px by default, so a long timestamp wraps. <code>timeWidth</code> takes a CSS length or a number of px, or <code>"auto"</code> to size the column to the widest
	timestamp (every row shares it, capped at half the width). The connector line sits under the markers, so it follows the column. On phones the time moves under the title.
</p>
<div class="demo"><Timeline {items} timeWidth="auto" /></div>
<pre><code>{code}</code></pre>

<h2>Recipe: titles that open the entry</h2>
<p>
	Give an item an <code>href</code> and its title becomes a link (a plain anchor, so a client-side router handles it), with the theme's focus ring. Items without
	one keep a plain title. The <code>title</code> snippet replaces the title text, for a badge or a highlighted match; with an <code>href</code> it renders inside
	the link, so keep other buttons and links out of it.
</p>
<div class="demo"><Timeline items={linked} timeWidth="auto" /></div>
<pre><code>{linkCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
