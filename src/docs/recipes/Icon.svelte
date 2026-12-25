<script lang="ts">
	import { Icon, NavList } from '@ruckc/truss-ui';
	import { icons, type IconName } from '../../lib/icons/paths';

	const names = Object.keys(icons) as IconName[];
	const types = [
		{ label: 'Charters', href: '?type=charters', icon: { text: '📜' }, current: true },
		{ label: 'People', href: '?type=people', icon: { text: '👤' } },
		{ label: 'Places', href: '?type=places', icon: 'home' }
	];
	const glyphCode = `<Icon name={{ text: '📜' }} />

<!-- anywhere an icon is accepted, e.g. a NavList built from data -->
<NavList label="Types" collapseLabelBelow items={types.map((t) => ({ label: t.name, href: \`/types/\${t.id}\`, icon: { text: t.emoji } }))} />`;
</script>

<h2>Built-in icons</h2>
<p>
	Every name accepted by <code>name</code>: {names.length} glyphs on a 16×16 grid, drawn with a 1.5px stroke, square caps and mitered
	joins. For anything app-specific or brand-related, pass your own <code>{'{ path, viewBox }'}</code> definition, a text glyph (<code>{'{ text }'}</code>, below) or a snippet.
</p>
<ul class="gallery" data-testid="icon-gallery">
	{#each names as name (name)}
		<li data-icon={name}>
			<Icon {name} size={24} />
			<code>{name}</code>
		</li>
	{/each}
</ul>

<h2>Recipe: an emoji or a letter as an icon</h2>
<p>
	<code>{'{ text: \'📜\' }'}</code> draws a text glyph in the icon's box: centred, sized from the icon size so it lines up with the drawn icons, and in
	<code>currentColor</code> for letters. It works anywhere an icon is accepted (a nav link, a menu item, a button), which suits icons that users pick or that
	come from data. Like other icons it is hidden from assistive technology, so the label beside it stays the name; in <code>NavList</code>'s compact mode the
	label is the link's name and its tooltip. The text is escaped, so a user's choice is safe to pass. Keep it to one or two characters.
</p>
<div class="demo"><NavList label="Types" items={types} /></div>
<pre><code>{glyphCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.gallery { list-style: none; margin: 0 0 24px; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; }
	.gallery li { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 14px 6px 10px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md, 6px); }
	.gallery code { font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
</style>
