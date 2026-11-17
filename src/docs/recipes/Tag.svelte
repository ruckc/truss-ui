<script lang="ts">
	import { Tag, Cluster } from '@ruckc/truss-ui';

	const colors = ['#e11d48', '#0ea5e9', '#16a34a', '#f59e0b', '#7c3aed', '#facc15', '#1f2937'];
	const code = `<Tag color="#e11d48">Bug</Tag>                       <!-- tonal: a tint of the colour -->
<Tag color="#e11d48" variant="outlined">Bug</Tag>   <!-- outlined: a border in the colour -->

<!-- the same prop on ToggleChip (pressed = filled with the colour) and ChipGroup (per group, or per option) -->
<ToggleChip color="#7c3aed">Epic</ToggleChip>
<ChipGroup {options} color="#0ea5e9" />
<ChipGroup options={[{ value: 'bug', label: 'Bug', color: '#e11d48' }, { value: 'ui', label: 'UI', color: '#7c3aed' }]} />`;
</script>

<h2>Recipe: a custom colour (labels, categories)</h2>
<p>
	<code>color="#rrggbb"</code> (or <code>#rgb</code>) paints a Tag, a ToggleChip or the chips of a ChipGroup from data, for example a label colour a user picked. It overrides <code>intent</code>.
	A tonal tag gets a tint of the colour, an outlined tag a border in it, and a pressed ToggleChip is filled with it. The text colour is always derived (with the <code>contrast()</code> helper) so it reads at
	<strong>4.5:1</strong> in both the light and the dark theme: a colour that is too light or too dark is shifted toward black or white.
	Only hex colours are accepted; anything else (names, <code>rgb()</code>, other CSS) is ignored and the <code>intent</code> colours apply. The colour is applied as inline CSS variables, so it renders on the server
	and follows the theme without JavaScript.
</p>
<div class="demo">
	<Cluster gap={2}>{#each colors as c}<Tag color={c}>{c}</Tag>{/each}</Cluster>
	<br />
	<Cluster gap={2}>{#each colors as c}<Tag color={c} variant="outlined">{c}</Tag>{/each}</Cluster>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
