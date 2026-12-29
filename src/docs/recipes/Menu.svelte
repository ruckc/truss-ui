<script lang="ts">
	import { MenuButton, Avatar } from '@ruckc/truss-ui';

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
	const account = [
		{ type: 'header', label: 'Ada Lovelace', description: 'ada@example.com', avatar: { name: 'Ada Lovelace' } },
		{ label: 'Profile', icon: 'user' },
		{ label: 'Settings', icon: 'cog' },
		{ divider: true },
		{ label: 'Sign out', icon: 'arrow-right' }
	] as const;
	const accountCode = `<MenuButton label="Account" items={[
  { type: 'header', label: 'Ada Lovelace', description: 'ada@example.com', avatar: { name: 'Ada Lovelace' } },
  { label: 'Profile' },
  { label: 'Sign out' }
]}>
  {#snippet trigger({ open })}<Avatar name="Ada Lovelace" />{/snippet}
</MenuButton>`;

	let convos = $state(['Weekly headcount', 'Budget review', 'Roadmap']);
	const convoItems = $derived(convos.map((c) => ({ label: c, meta: '3h ago', action: { icon: 'archive', label: 'Archive', onselect: () => (convos = convos.filter((x) => x !== c)) } })));
	const actionCode = `const items = $derived(convos.map((c) => ({
  label: c,
  meta: '3h ago',
  action: { icon: 'archive', label: 'Archive', onselect: () => (convos = convos.filter((x) => x !== c)) }
})));

<MenuButton label="Conversations" icon="chat" {items} />`;

	const linkItems = [{ label: 'Open in Google Maps', icon: 'external-link', href: 'https://www.google.com/maps', target: '_blank' }, { label: 'Help', href: '#help' }];
	const linkCode = `const items = [
  { label: 'Directions in Google Maps', href: directionsUrl(at), target: '_blank' },  // rel="noopener noreferrer"
  { label: 'Help', href: '/help', rel: 'help' }
];

<MenuButton label="Share" {items} />`;

	const NOW = Date.now();
	const recentItems = [{ label: 'Weekly headcount', time: NOW - 5 * 60_000 }, { label: 'Budget review', time: NOW - 3 * 3_600_000, meta: 'draft' }, { label: 'Roadmap', time: NOW - 2 * 86_400_000, shortcut: 'mod+r' }];
	const recentCode = `const items = [
  { label: 'Weekly headcount', time: lastUsed },   // "5m", live
  { label: 'Budget review', time: lastUsed, meta: 'draft' }
];

<MenuButton label="Recent" icon="clock" {items} />`;

	const layerNames = ['Roads', 'Rivers', 'Parcels'];
	let layers = $state<Record<string, boolean>>({ Roads: true, Rivers: false, Parcels: false });
	const layerItems = $derived(layerNames.map((l) => ({ label: l, checked: layers[l], keepOpen: true, onselect: () => (layers[l] = !layers[l]) })));
	const layersCode = `let layers = $state({ Roads: true, Rivers: false, Parcels: false });
const items = $derived(
  Object.keys(layers).map((l) => ({ label: l, checked: layers[l], keepOpen: true, onselect: () => (layers[l] = !layers[l]) }))
);

<MenuButton label="Layers" icon="layers" {items} />`;
</script>

<p>The keyboard-focused item draws a focus ring in addition to the highlight background that hover also uses, so focus stays visible without relying on a colour change alone.</p>
<h2>Recipe: secondary text on menu items</h2>
<p>
	<code>shortcut</code> renders keys (a space becomes "then"), so use <code>meta</code> for any other trailing text such as a time, a count or a status:
	it is right-aligned, muted plain text, shown before the shortcut when both are set. <code>description</code> adds a muted second line under the label.
	Long labels and descriptions truncate with an ellipsis, so the meta stays visible in a narrow (for example 320px) menu. The item's accessible name is
	what the row shows, in order: the label, the description, the meta and the keys.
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

<h2>Recipe: an account menu with an avatar trigger</h2>
<p>
	<code>trigger</code> on <code>MenuButton</code> replaces the label, icon and chevron with your own content, rendered inside the real button, so
	<code>aria-haspopup</code>, <code>aria-expanded</code>, keyboard and focus work as for any trigger. The snippet receives <code>{'{ open }'}</code>. The button needs
	an accessible name: it uses <code>label</code> unless you pass <code>aria-label</code>. A <code>{'{ type: \'header\', label, description?, avatar? }'}</code> entry adds a non-interactive
	row at the top of the menu: it is not focusable, arrow keys skip it, and <code>avatar</code> is an <code>AvatarSource</code>, <code>{'{ src?, name, referrerpolicy?, crossorigin? }'}</code> (rendered with <code>Avatar</code>, the last two passed to its
	<code>&lt;img&gt;</code>: <code>referrerpolicy: 'no-referrer'</code> for Google sign-in pictures, which can answer 403 depending on the Referer), or a snippet.
	Existing <code>{'{ heading }'}</code> entries are unchanged. <code>tooltip</code> adds a hover/focus hint to the trigger.
</p>
<div class="demo">
	<MenuButton label="Account" items={account as any} tooltip="Your account">
		{#snippet trigger()}<Avatar name="Ada Lovelace" />{/snippet}
	</MenuButton>
</div>
<pre><code>{accountCode}</code></pre>

<h2>Recipe: a multi-select layers menu</h2>
<p>
	An item with <code>checked</code> is a checkbox item (<code>role="menuitemcheckbox"</code>, <code>aria-checked</code>). Choosing an item closes the menu, which is right for a
	single choice; set <code>keepOpen</code> on the item to leave the menu open (focus stays on the item, Space and Enter toggle it, Escape closes the menu and returns focus to the trigger) so several can be toggled in one visit.
	With a boolean record, map it to items and flip the key in <code>onselect</code>: the menu re-renders with the new <code>checked</code> values. It works in <code>MenuButton</code>, <code>ContextMenu</code> and <code>Menu</code>.
</p>
<div class="demo"><MenuButton label="Layers" icon="layers" items={layerItems} /> <span>On: {layerNames.filter((l) => layers[l]).join(', ') || 'none'}</span></div>
<pre><code>{layersCode}</code></pre>

<h2>Recipe: a secondary action on a row</h2>
<p>
	<code>action</code> adds a small icon button at the trailing edge of a row, after <code>meta</code> and <code>shortcut</code>, for something you do to the row without choosing it (Archive, Remove).
	It is <code>{'{ icon, label, onselect, danger?, keepOpen? }'}</code>. On a mouse it appears on hover and on the focused row; on a touch screen it is always visible. It sits in space reserved on the row, so showing it never widens the row.
	With the keyboard, ArrowRight on a row moves to its action, ArrowLeft returns, Enter or Space runs it, and Delete or Backspace on the row runs it without leaving the row. The action is a menu item of its own, a sibling of the row
	(nothing is nested), named <code>Archive, Weekly headcount</code>, and running it does not select the row. <code>keepOpen</code> defaults to <code>true</code> here, so several rows can be handled in one visit and focus moves to the next row when this one
	leaves <code>items</code>; <code>keepOpen: false</code> closes the menu. A disabled item or one with a submenu has no action. It works in <code>MenuButton</code>, <code>ContextMenu</code> and <code>Menu</code>.
</p>
<div class="demo"><MenuButton label="Conversations" icon="chat" items={convoItems} /> <span>{convos.length} left</span></div>
<pre><code>{actionCode}</code></pre>

<h2>Recipe: a live relative time on a row</h2>
<p>
	<code>time</code> takes a <code>Date</code>, epoch milliseconds or an ISO string and shows it right-aligned as a narrow relative time ("now", "5m", "3h", "2d"), like <code>ChatSession.time</code>. It keeps itself current, so a menu of recent files or
	conversations does not need a clock of its own that rebuilds <code>items</code>. Along the row the order is <code>meta</code>, <code>time</code>, <code>shortcut</code>, then the secondary <code>action</code>. The time has a minimum width and tabular figures,
	so a tick from "9m" to "10m" never widens the row; its title is the absolute time. Assistive technology skips the short text and announces the long form ("5 minutes ago") as part of the item's description, not its name. Rendered on the server it shows the absolute
	UTC time until the page is mounted, as <code>RelativeTime</code> does. It works in <code>MenuButton</code>, <code>ContextMenu</code> and <code>Menu</code>.
</p>
<div class="demo"><MenuButton label="Recent" icon="clock" items={recentItems} /></div>
<pre><code>{recentCode}</code></pre>

<h2>Recipe: links that open a new tab</h2>
<p>
	An item with <code>href</code> is a real link (middle-click and the browser's "open in new tab" work). <code>target</code> and <code>rel</code> go on it: with
	<code>target: '_blank'</code> the <code>rel</code> defaults to <code>noopener noreferrer</code>, the row gets a trailing external-link icon and its accessible name ends
	in "(opens in new tab)" (translatable as <code>Menu.newTab</code>, and <code>SplitButton.newTab</code>), like <code>Link</code>. An explicit <code>rel</code> wins. On a phone such a link
	can hand off to an app (Google Maps). It works in <code>Menu</code>, <code>MenuButton</code>, <code>ContextMenu</code> and <code>SplitButton</code>; a plain click on an item that also has
	<code>onselect</code> runs it instead of following the link.
</p>
<div class="demo"><MenuButton label="Share" icon="share" items={linkItems} /></div>
<pre><code>{linkCode}</code></pre>
