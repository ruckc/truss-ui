<script lang="ts">
	import { TextDiff, diffWords } from '@ruckc/truss-ui';

	const before = 'The quick brown fox jumps over the lazy dog.';
	const after = 'The slow brown fox leaps over the lazy cat.';
	const code = `<TextDiff old={before} new={after} />

<!-- precomputed tokens (from a server or your own algorithm) -->
<TextDiff tokens={[{ type: 'eq', text: 'The ' }, { type: 'del', text: 'quick' }, { type: 'ins', text: 'slow' }]} />

diffWords(before, after)   // [{ type: 'eq' | 'ins' | 'del', text }, ...]`;
</script>

<h2>Recipe: a word-level diff of two strings</h2>
<p>
	<code>TextDiff</code> compares <code>old</code> and <code>new</code> word by word (a longest-common-subsequence diff, computed by the exported <code>diffWords</code>) and shows removed words in <code>&lt;del&gt;</code> and added words in
	<code>&lt;ins&gt;</code>. It is a few lines of presentational markup with no editor: use it for a changelog line, an edited comment or a form field's history, and the Monaco-based diff views only for code.
	Changes are never colour-only: inserted text is underlined, deleted text is struck through, and each run is preceded by visually hidden "inserted:" or "deleted:" text for screen readers. Text is rendered as text, never as HTML.
	Pass <code>tokens</code> to render a diff you computed elsewhere.
</p>
<div class="demo"><TextDiff old={before} new={after} /></div>
<pre><code>{code}</code></pre>
<p>Tokens for this example: <code>{JSON.stringify(diffWords(before, after).map((t) => `${t.type}:${t.text}`))}</code></p>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
