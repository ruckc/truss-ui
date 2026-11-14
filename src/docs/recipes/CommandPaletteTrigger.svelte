<script lang="ts">
	import { CommandPalette, CommandPaletteTrigger } from '@ruckc/truss-ui';

	let open = $state(false);
	const code = `<CommandPaletteTrigger bind:open placeholder="Search…" />
<CommandPalette bind:open />`;
</script>

<h2>Recipe: a search-field button for the top bar</h2>
<p>
	It looks like a search field and opens the palette when pressed, showing the palette's shortcut. Below 640px (<code>collapseBelow</code>) it becomes an icon-only button; the text stays as its accessible name.
	Bind <code>open</code> to the same state as <code>CommandPalette</code>.
</p>
<div class="demo"><CommandPaletteTrigger bind:open placeholder="Search…" /><CommandPalette bind:open /></div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
