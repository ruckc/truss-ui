<script lang="ts">
	import { Toolbar, ToolbarSeparator, Button } from '@ruckc/truss-ui';

	const code = `<Toolbar label="Formatting" overflow="menu">
  <Button variant="minimal" onclick={cut}>Cut</Button>
  <Button variant="minimal" onclick={copy}>Copy</Button>
  <ToolbarSeparator />
  <Button variant="minimal" icon="cog" aria-label="Bold" data-menu-label="Toggle bold" pressed={bold} onclick={toggleBold} />
  <Button variant="minimal" data-menu-pin onclick={save}>Save</Button>   <!-- never moves into the menu -->
</Toolbar>`;
	let bold = $state(false);
</script>

<h2>Recipe: a toolbar that does not wrap</h2>
<p>
	By default a toolbar wraps onto more rows. <code>overflow="scroll"</code> keeps one row that scrolls sideways (arrow-key focus scrolls the focused item into view).
	<code>overflow="menu"</code> is priority-plus: items that do not fit, in order from the end, move into a trailing "more" menu button, re-measured with a
	<code>ResizeObserver</code> whenever the bar resizes or its items change. Resize the frame below.
</p>
<p>
	Every direct child is one item. A plain button or link with an <code>aria-label</code> or text moves into the menu under that name; give a different menu
	name with <code>data-menu-label</code> (a toggle button called "Bold" can read "Toggle bold"). Choosing the entry clicks the original control, so its
	<code>onclick</code> runs as usual, and <code>aria-pressed</code> shows as a checked entry. A <code>ToolbarSeparator</code> becomes a divider. Inputs, selects,
	segmented controls, and anything with <code>data-menu-pin</code> stay in the bar. It is still one tab stop with arrow-key roving focus; the menu button is the last stop.
	Name the menu with <code>moreLabel</code>.
</p>
<div class="demo frame">
	<Toolbar label="Formatting" overflow="menu">
		<Button variant="minimal">Cut</Button>
		<Button variant="minimal">Copy</Button>
		<ToolbarSeparator />
		<Button variant="minimal" icon="cog" aria-label="Bold" data-menu-label="Toggle bold" pressed={bold} onclick={() => (bold = !bold)} />
		<Button variant="minimal">Paste</Button>
		<Button variant="minimal">Undo</Button>
		<Button variant="minimal">Redo</Button>
		<Button variant="minimal" data-menu-pin>Save</Button>
	</Toolbar>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.frame { resize: horizontal; overflow: hidden; width: 360px; max-width: 100%; }
</style>
