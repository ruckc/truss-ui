<script lang="ts">
	import { Markdown } from '@ruckc/truss-markdown';

	let source = $state('# Release notes\n\nSupports **bold**, *italic*, ~~strikethrough~~, `inline code` and [links](https://example.com), plus bare links like https://example.com/docs and www.example.org.\n\n- lists\n  - and nested lists\n- [x] task items\n- [ ] still to do\n\n> quotes\n\n| Syntax | Renders as | Notes |\n|:--|:-:|--:|\n| `~~x~~` | <del> | strikethrough |\n| `https://a.io` | a link | autolink |\n| `a \\| b` | a pipe | escaped |\n\n```ts\nexport function sum(a: number, b: number): number {\n  return a + b; // typed\n}\n```\n\n<script>alert(1)</scr' + 'ipt> and [a bad link](javascript:alert(1)) stay as text.');

	const code = `<Markdown text={source} />

<!-- swap the code block (for example with CodeBlock from @ruckc/truss-code, which has the same Copy button and shares the editor theme) or handle links yourself -->
<Markdown text={source} {code} {link} />
{#snippet code({ lang, text })}<CodeBlock code={text} language={lang} copy />{/snippet}
{#snippet link({ href, children })}<a {href} onclick={navigate}>{@render children()}</a>{/snippet}`;
</script>

<h2>Recipe: rendering untrusted Markdown</h2>
<p>
	Edit the source on the left. The text is parsed to a tree and drawn with Svelte elements, so markup in it is shown as text, and only <code>http</code>, <code>https</code> and <code>mailto</code> links become
	links. It understands GitHub-style tables (with <code>:---</code>, <code>:---:</code> and <code>---:</code> alignment, <code>\|</code> for a literal pipe, and a sideways-scrolling, focusable region for wide ones), <code>~~strikethrough~~</code>, bare <code>https://</code>, <code>http://</code> and <code>www.</code> links
	(trailing punctuation stays outside the link), <code>&lt;https://...&gt;</code> links, <code>- [ ]</code> task items (read-only checkboxes) and <code>![alt](url)</code> images, which show the alt text as a link and never load the image.
	Fenced code gets syntax highlighting for the common languages, a language label, and a Copy button (it announces "Copied" politely). The block scrolls sideways and can be focused to scroll with the keyboard.
</p>
<div class="demo">
	<textarea bind:value={source} rows="14" aria-label="Markdown source"></textarea>
	<div class="out"><Markdown text={source} /></div>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	textarea { box-sizing: border-box; width: 100%; padding: 8px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); background: var(--tr-surface-container-low); color: var(--tr-on-surface); font: 13px/1.4 var(--tr-font-mono); font-size: max(13px, var(--tr-text-input-min)); }
	.out { min-width: 0; }
</style>
