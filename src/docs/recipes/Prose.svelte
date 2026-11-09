<script lang="ts">
	import { Prose } from '@ruckc/truss-ui';

	// Stands in for HTML you did not write: marked output, a CMS field, a build-time render of CREDITS.md.
	const html = `<h2>Credits</h2>
<p>Built with <strong>open source</strong> software and <em>generous</em> contributors. See <a href="#">the repository</a> or run <code>npm run build</code>.</p>
<ul><li>Songs from the public domain</li><li>Engraving by <a href="#">Example</a></li></ul>
<blockquote><p>Credit where it is due.</p></blockquote>
<table><thead><tr><th>Piece</th><th>Composer</th><th>Licence</th><th>Source</th><th>Year</th></tr></thead>
<tbody><tr><td>Minuet in G</td><td>Anonymous</td><td>Public domain</td><td>IMSLP</td><td>1725</td></tr></tbody></table>
<pre><code>MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software.</code></pre>`;

	const code = `<script>
  import { Prose } from '@ruckc/truss-ui';
  import { marked } from 'marked';
  const html = marked.parse(markdown); // or DOMPurify.sanitize(cms.body)
<\/script>

<Prose size="md" maxWidth="70ch">{@html html}</Prose>`;
	const md = `<script>
  import { Markdown } from '@ruckc/truss-markdown';
<\/script>

<Prose><Markdown text={source} /></Prose>`;
</script>

<h2>Recipe: style HTML you do not control</h2>
<p>
	<code>base.css</code> leaves bare elements alone, so Markdown output or CMS content comes out unstyled. Wrap it in <code>Prose</code>: headings use the display font and the text scale, lists and links match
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

<h2>Recipe: with truss-markdown</h2>
<p>
	<code>Markdown</code> from <code>@ruckc/truss-markdown</code> renders its own styled elements. Use <code>Prose</code> when the HTML already exists, or when the site keeps its own Markdown pipeline.
</p>
<pre><code>{md}</code></pre>
