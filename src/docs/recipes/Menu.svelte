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
	const tip = `{ label: 'Delete', disabled: true, tooltip: 'You need write access' }`;
	const withTip = [{ label: 'Rename' }, { label: 'Delete', disabled: true, tooltip: 'You need write access' }];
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

<h3>Tooltips and disabled items</h3>
<p>
	<code>tooltip</code> shows a short text on hover and focus, for example why an item is disabled. It works in <code>Menu</code>, <code>MenuButton</code>, <code>ContextMenu</code> and <code>SplitButton</code> and is part of the item's accessible description.
	A disabled item that has a <code>tooltip</code> stays focusable (<code>aria-disabled</code> instead of <code>disabled</code>, so the arrow keys reach it and the tooltip shows on focus) and does nothing when chosen; a disabled item without one is skipped as before.
</p>
<div class="demo"><MenuButton label="Actions" items={withTip} /></div>
<pre><code>{tip}</code></pre>
