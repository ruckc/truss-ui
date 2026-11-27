<script lang="ts">
	import { Prose } from '#lib';

	let {
		theme = 'light',
		density = 'default',
		narrow = false,
		empty = false,
		...rest
	}: { empty?: boolean; theme?: 'light' | 'dark'; density?: 'compact' | 'default' | 'comfortable'; narrow?: boolean; [k: string]: any } = $props();

	// Prose styles whatever elements it contains, so the sample is plain markup here (no raw-HTML injection anywhere in the harness).
	const long = 'A'.repeat(20) + ' ' + 'word '.repeat(40);
	const img = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" fill="#888"/></svg>')}`;
	const code = `const veryLongLine = "${'x'.repeat(120)}";`;
</script>

<div data-theme={theme} data-density={density} style="width: {narrow ? 375 : 700}px; max-width: 100%; padding: 8px; box-sizing: border-box; background: var(--tr-surface); color: var(--tr-on-surface)">
	{#if empty}<Prose data-testid="lp" {...rest} />{:else}<Prose data-testid="lp" {...rest}>
		<h1>Title</h1>
		<p>Intro with <strong>strong</strong>, <em>emphasis</em>, <code>inline code</code> and <a href="/docs">a link</a>.</p>
		<h2>Section</h2>
		<p>{long}</p>
		<h3>Lists</h3>
		<ul><li>First</li><li>Second<ul><li>Nested</li></ul></li></ul>
		<ol><li>One</li><li>Two</li></ol>
		<h4>Quote</h4>
		<blockquote><p>Quoted text.</p></blockquote>
		<hr />
		<p><img alt="Sample" width="120" height="60" src={img} /></p>
		<!-- a scrolling code block is reached by keyboard through its own tab stop (see Prose docs) -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<pre tabindex="0"><code>{code}</code></pre>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<table tabindex="0"><caption>Pieces</caption><thead><tr><th>Piece</th><th>Composer</th><th>Licence</th><th>Source</th><th>Year</th><th>Notes</th><th>Link</th></tr></thead>
		<tbody><tr><td>Minuet in G major for beginners</td><td>Anonymous</td><td>Public domain</td><td>IMSLP</td><td>1725</td><td>Arranged for piano</td><td>example.com</td></tr></tbody></table>
		<p>Last paragraph.</p>
	</Prose>{/if}
</div>
