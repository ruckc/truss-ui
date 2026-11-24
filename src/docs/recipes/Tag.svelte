<script lang="ts">
	import { Tag, Cluster } from '@ruckc/truss-ui';

	let repos = $state([{ name: 'billing', main: true }, { name: 'web', main: false }, { name: 'a-repository-with-a-very-long-name', main: false }]);
	const actionsCode = `<Tag icon="dataset" intent="primary" onremove={() => remove(repo)}
  actions={[{ icon: 'star', label: 'Direct push to main', pressed: repo.direct, onselect: () => toggle(repo) }]}>
  {repo.name}
</Tag>
<!-- the star button is named "Direct push to main billing"; the tag has no nested buttons even with href or onclick -->`;
	const colors =['#e11d48', '#0ea5e9', '#16a34a', '#f59e0b', '#7c3aed', '#facc15', '#1f2937'];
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

<h2>Recipe: a chip with inline actions</h2>
<p>
	<code>actions</code> adds icon buttons after the label (a repository chip with "direct push to main" and "remove"). Each action is <code>{'{ icon, label, onselect, pressed?, disabled? }'}</code> and is a real button, reachable with
	Tab, named by its <code>label</code> followed by the tag's text (<code>Remove Billing</code>). A <code>pressed</code> value makes it a toggle (<code>aria-pressed</code> and a ring). They come before the <code>onremove</code> button
	and work with <code>intent</code>, <code>variant</code>, <code>color</code> and both themes. Give the tag an <code>icon</code> (or <code>iconSnippet</code>) for a leading icon, an <code>href</code> to make the label a link, or an <code>onclick</code> to make it a button: the
	actions sit beside that link or button, never inside it, so no interactive element is nested in another. A long label ends in an ellipsis inside a constrained container; put the tags in a <code>Cluster</code> to wrap them.
</p>
<div class="demo" id="repos">
	<Cluster gap={2}>
		{#each repos as r, i (r.name)}
			<Tag icon="dataset" href="#repos" intent={r.main ? 'primary' : 'neutral'} actions={[{ icon: 'star', label: 'Direct push to main', pressed: r.main, onselect: () => (r.main = !r.main) }]} removeLabel="Remove" onremove={() => repos.splice(i, 1)}>{r.name}</Tag>
		{/each}
	</Cluster>
</div>
<pre><code>{actionsCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
