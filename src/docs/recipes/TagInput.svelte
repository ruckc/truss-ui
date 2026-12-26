<script lang="ts">
	import { TagInput } from '@ruckc/truss-ui';

	let value = $state<string[]>(['src/*']);
	const code = `<TagInput bind:value suggestions={['src/*', 'docs/**', 'README.md']}
  note={(t) => \`Matches \${t.length} characters\`}
  warn={(t) => (t === '*' ? 'Matches everything' : undefined)} />`;
	let places = $state<string[]>(['Augusta, Georgia 1806-1821']);
	const placesCode = `<!-- only Enter ends a tag; a paste is split into lines -->
<TagInput label="Places lived" bind:value={places} separators={['Enter']} />`;
	const changeCode = `<TagInput label="Globs" bind:value={globs} onchange={(globs) => preview(globs)} />
<MultiSelect label="Teams" {options} bind:value={teams} onchange={(teams) => loadMembers(teams)} />`;
</script>

<h2>Recipe: suggestions, notes and warnings</h2>
<p>
	<code>suggestions</code> render as "+ s" chips that add the tag (hidden once added, filtered by the draft). <code>note</code> and <code>warn</code> give a tag a tooltip
	and an <code>aria-describedby</code> description; a warned tag turns warning-coloured but is still added.
</p>
<div class="demo"><TagInput ariaLabel="Globs" bind:value suggestions={['src/*', 'docs/**', 'README.md']} note={(t) => `Matches ${t.length} characters`} warn={(t) => (t === '*' ? 'Matches everything' : undefined)} /></div>
<pre><code>{code}</code></pre>

<h2>Recipe: tags that contain commas</h2>
<p>
	<code>separators</code> are the keys and typed characters that end a tag: <code>[',', 'Enter']</code> by default. A pasted text, and the text left in the field when it loses the focus,
	is split on the same characters: each one-character separator, and line breaks when <code>'Enter'</code> is one. With <code>{"separators={['Enter']}"}</code> a comma is part of the tag,
	so "Augusta, Georgia 1806-1821" stays one, typed or pasted, while a pasted list of lines still becomes one tag per line.
</p>
<div class="demo"><TagInput ariaLabel="Places lived" bind:value={places} separators={['Enter']} /></div>
<pre><code>{placesCode}</code></pre>

<h2>Recipe: react to a change</h2>
<p>
	<code>onchange</code> receives the new list after the user adds or removes a tag, once <code>value</code> is updated (once for a whole paste). It does not run when your code sets
	<code>value</code>, or when every typed tag was rejected. <code>MultiSelect</code> has the same callback.
</p>
<pre><code>{changeCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
