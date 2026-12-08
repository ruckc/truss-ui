<script lang="ts">
	import { Prose } from '@ruckc/truss-ui';
	import { Markdown } from '@ruckc/truss-markdown';

	// Stands in for HTML you did not write: a CMS field, a build-time render of CREDITS.md.
	const html = `<h2>Credits</h2>
<p>Built with <strong>open source</strong> software and <em>generous</em> contributors. See <a href="#">the repository</a> or run <code>npm run build</code>.</p>
<ul><li>Songs from the public domain</li><li>Engraving by <a href="#">Example</a></li></ul>
<blockquote><p>Credit where it is due.</p></blockquote>
<table><thead><tr><th>Piece</th><th>Composer</th><th>Licence</th><th>Source</th><th>Year</th></tr></thead>
<tbody><tr><td>Minuet in G</td><td>Anonymous</td><td>Public domain</td><td>IMSLP</td><td>1725</td></tr></tbody></table>
<pre><code>MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software.</code></pre>`;

	const code = `<script>
  import { Prose } from '@ruckc/truss-ui';
  import DOMPurify from 'dompurify';
  const html = DOMPurify.sanitize(cms.body); // HTML you were given; for Markdown use <Markdown> above
<\/script>

<Prose size="md" maxWidth="70ch">{@html html}</Prose>`;
	const source = '## Release notes\n\nRendered **without** `{@html}`: see [the changelog](https://example.com).\n\n- tables, task lists and code blocks\n- <b>tags</b> in the text stay as text';
	const md = `<script>
  import { Markdown } from '@ruckc/truss-markdown';
<\/script>

<Markdown text={source} />`;
</script>

<h2>Recipe: Markdown text? Use Markdown, not &#123;@html&#125;</h2>
<p>
	If what you have is Markdown, you do not need <code>Prose</code>, <code>marked</code> or <code>&#123;@html&#125;</code>. <code>Markdown</code> from <code>@ruckc/truss-markdown</code> parses the text to a tree and draws it with Svelte elements, styled with the same tokens,
	so HTML in the text shows as text and only <code>http</code>, <code>https</code> and <code>mailto</code> links become links. It is safe for untrusted input such as user comments or model replies. See <a href="/docs/markdown/">Markdown</a>.
</p>
<div class="demo">
	<div class="cell" style="max-width: 560px"><Markdown text={source} /></div>
</div>
<pre><code>{md}</code></pre>

<h2>Recipe: style HTML that already exists</h2>
<p>
	<code>base.css</code> leaves bare elements alone, so a CMS field, a prerendered page or the output of your own Markdown pipeline comes out unstyled. Wrap it in <code>Prose</code>: headings use the display font and the text scale, lists and links match
	<code>List</code> and <code>Link</code>, <code>code</code> and <code>pre</code> use the mono font on container fills, and tables get hairlines and a header fill. Tables and <code>pre</code> scroll sideways instead of widening the page.
	<code>maxWidth</code> caps the line length. <code>Prose</code> never inserts HTML itself: you pass <code>&#123;@html&#125;</code> as children, so sanitise anything untrusted first.
</p>
<div class="demo">
	<div class="cell" style="max-width: 560px">
		<Prose size="md" maxWidth="70ch">{@html html}</Prose>
	</div>
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: wrap long code lines</h2>
<p><code>wrap</code> makes <code>pre</code> blocks wrap instead of scroll, which suits licence texts.</p>
<div class="demo">
	<div class="cell" style="max-width: 360px">
		<Prose wrap>{@html '<pre>Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files.</pre>'}</Prose>
	</div>
</div>

