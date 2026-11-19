<script lang="ts">
	import { TableOfContents } from '@ruckc/truss-ui';

	let active = $state<string>();

	const auto = `<!-- collects the h2 and h3 that are direct children of .doc when the page mounts -->
<TableOfContents container=".doc" selector=":scope > h2, :scope > h3" class="aside" />`;
	const given = `<TableOfContents
  title="Contents"
  items={[{ id: 'intro', label: 'Intro' }, { id: 'api', label: 'API', level: 1 }, { id: 'props', label: 'Props', level: 2 }]}
  offset={56}
  bind:active
/>`;
	const sticky = `.aside { position: sticky; top: 16px; }`;
</script>

<h2 id="recipe-list">Recipe: an "On this page" list for a long page</h2>
<p>
	Leave out <code>items</code> and the headings matching <code>selector</code> (default <code>h2, h3</code>) inside <code>container</code> are collected on mount, each given an id from its
	text. The list follows your reading position with an <code>IntersectionObserver</code> and works inside a scrolling container such as the <code>Shell</code> main area (it finds the
	headings' nearest scrolling ancestor, or take <code>scroller</code>). Set <code>offset</code> to the height of anything fixed over the top of the scroller. The links keep a plain
	<code>#id</code> href, and scroll smoothly (instantly with reduced motion). This documentation site uses it on every page.
</p>
<div class="demo">
	<p>The current heading of this page is <code>{active ?? 'none yet'}</code>; the list is on the right of the wide docs layout.</p>
	<TableOfContents
		title="Contents"
		bind:active
		items={[
			{ id: 'recipe-list', label: 'The list' },
			{ id: 'recipe-given-items', label: 'Given items' },
			{ id: 'recipe-nested', label: 'Nested', level: 2 }
		]}
	/>
</div>
<pre><code>{auto}</code></pre>
<pre><code>{sticky}</code></pre>

<h2 id="recipe-given-items">Recipe: given items</h2>
<p>Pass <code>items</code> (id, label, optional <code>level</code> for indentation) when the headings are rendered elsewhere or you want a curated list. <code>bind:active</code> reads the current id.</p>
<pre><code>{given}</code></pre>
<h3 id="recipe-nested">Nested entry</h3>
<p>This heading is the target of the third item above.</p>
