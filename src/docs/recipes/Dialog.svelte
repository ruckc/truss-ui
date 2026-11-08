<script lang="ts">
	const code = `<Dialog title="Preview" size="full" bind:open>…</Dialog>
<Dialog title="Export" width="900px" bind:open>…</Dialog>`;
</script>

<h2>Recipe: wide and full-size dialogs</h2>
<p>
	Sizes run <code>sm</code> (360px), <code>md</code>, <code>lg</code> (720px), <code>xl</code> (1100px) and <code>full</code>, which fills the viewport in both directions
	minus a margin, for previews and editors. <code>width</code> takes any CSS length and overrides the width the size gives (a <code>full</code> dialog keeps its height);
	every width stays capped to the viewport.
</p>
<pre><code>{code}</code></pre>
