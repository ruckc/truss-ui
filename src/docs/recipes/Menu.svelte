<script lang="ts">
	import { MenuButton } from '@ruckc/truss-ui';

	const chats = [
		{ label: 'Quarterly planning', meta: 'just now', description: 'Roadmap, hiring and the budget review' },
		{ label: 'A very long conversation title that would not fit in a narrow sidebar menu', meta: '3h ago' },
		{ label: 'Release notes', meta: '2 days ago', shortcut: 'mod+r' }
	];
	const code = `<MenuButton label="Recent chats" items={[
  { label: 'Quarterly planning', meta: 'just now', description: 'Roadmap, hiring and the budget review' },
  { label: 'Release notes', meta: '2 days ago', shortcut: 'mod+r' }
]} />`;
</script>

<h2>Recipe: secondary text on menu items</h2>
<p>
	<code>shortcut</code> renders keys (a space becomes "then"), so use <code>meta</code> for any other trailing text such as a time, a count or a status:
	it is right-aligned, muted plain text, shown before the shortcut when both are set. <code>description</code> adds a muted second line under the label.
	Long labels and descriptions truncate with an ellipsis, so the meta stays visible in a narrow (for example 320px) menu. The item's accessible name stays
	the label; the description and meta are announced as its accessible description.
</p>
<div class="demo"><MenuButton label="Recent chats" items={chats} /></div>
<pre><code>{code}</code></pre>
