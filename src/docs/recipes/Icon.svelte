<script lang="ts">
	import { Icon } from '@ruckc/truss-ui';
	import { icons, type IconName } from '../../lib/icons/paths';

	const names = Object.keys(icons) as IconName[];
</script>

<h2>Built-in icons</h2>
<p>
	Every name accepted by <code>name</code>: {names.length} glyphs on a 16×16 grid, drawn with a 1.5px stroke, square caps and mitered
	joins. For anything app-specific or brand-related, pass your own <code>{'{ path, viewBox }'}</code> definition or a snippet.
</p>
<ul class="gallery" data-testid="icon-gallery">
	{#each names as name (name)}
		<li data-icon={name}>
			<Icon {name} size={24} />
			<code>{name}</code>
		</li>
	{/each}
</ul>

<style>
	.gallery { list-style: none; margin: 0 0 24px; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; }
	.gallery li { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 14px 6px 10px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md, 6px); }
	.gallery code { font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
</style>
