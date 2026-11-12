<script lang="ts">
	import { CodeEditor, CodeBlock, DiffView, DiffFiles, DiffEditor, type CodeMarker, type CompletionItem, type DiffFileInput } from '@ruckc/truss-code';
	import { Tabs, Switch, Tag } from '@ruckc/truss-ui';
	import { MergeView } from '@ruckc/truss-code';

	// ───── three-way merge
	const mergeBase = "import { load } from './load';\n\nexport function greet(name: string) {\n\tconst title = 'Hello';\n\treturn `${title}, ${name}!`;\n}\n\nexport const retries = 3;\n";
	const mergeOurs = mergeBase.replace('{ load }', '{ load, save }').replace("'Hello'", "'Hi'").replace('retries = 3', 'retries = 5');
	const mergeTheirs = mergeBase.replace("import { load } from './load';\n\n", '').replace("'Hello'", "'Howdy'").replace('retries = 3', 'retries = 4\nexport const timeout = 30;');
	let merged = $state('');
	let mergeStatus = $state('');

	// ───── editor with tabs: one model per path, so each tab keeps its own undo history
	let files = $state<Record<string, string>>({
		'query.sql': "select u.id, u.name, count(o.id) as orders\nfrom users u\njoin orders o on o.user_id = u.id\nwhere u.created_at > '2024-01-01'\ngroup by u.id, u.name\norder by orders desc;\n",
		'app.ts': "export function total(items: { price: number; qty: number }[]): number {\n\treturn items.reduce((sum, i) => sum + i.price * i.qty, 0);\n}\n",
		'config.yaml': 'server:\n  port: 8080\n  tls: false\nfeatures:\n  - search\n  - export\n'
	});
	const tabs = Object.keys(files).map((id) => ({ id, label: id }));
	let active = $state('query.sql');
	let log = $state('');
	let minimap = $state(false);
	let wrap = $state(false);

	const markers = $derived<CodeMarker[]>(active === 'query.sql' ? [{ line: 3, col: 1, endCol: 5, severity: 'warning', message: 'Prefer an explicit INNER JOIN', source: 'lint' }, { line: 6, col: 10, endCol: 16, severity: 'info', message: 'Alias from the select list' }] : []);
	const schema: Record<string, string[]> = { users: ['id', 'name', 'created_at', 'email'], orders: ['id', 'user_id', 'total', 'placed_at'] };
	function completions({ language, word }: { language: string; word: string }): CompletionItem[] {
		if (language !== 'sql') return [];
		return [
			...Object.keys(schema).map((t) => ({ label: t, kind: 'table' as const, detail: `${schema[t].length} columns` })),
			...[...new Set(Object.values(schema).flat())].map((c) => ({ label: c, kind: 'column' as const })),
			{ label: 'sel*', insertText: 'select * from ${1:table};', kind: 'snippet' as const, snippet: true, detail: 'select all' }
		].filter((i) => !word || i.label.toLowerCase().includes(word.toLowerCase()));
	}

	// ───── diffs
	const oldText = "import { a } from './a';\n\nexport function greet(name: string) {\n\treturn 'Hello, ' + name;\n}\n\nexport const version = 1;\n";
	const newText = "import { a, b } from './a';\n\nexport function greet(name: string, punctuation = '!') {\n\treturn `Hello, ${name}${punctuation}`;\n}\n\nexport const version = 2;\n";
	let layout = $state<'unified' | 'split'>('unified');
	let modified = $state(newText);
	const changed: DiffFileInput[] = [
		{ path: 'src/greet.ts', old: oldText, new: newText },
		{ path: 'src/lib/util.ts', status: 'added', old: '', new: "export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));\n" },
		{ path: 'docs/old.md', status: 'deleted', old: '# Old notes\n\nSuperseded.\n', new: '' },
		{ path: 'src/index.ts', oldPath: 'src/main.ts', old: "import './app';\n", new: "import './app';\nimport './theme';\n" }
	];
	const patch = `diff --git a/README.md b/README.md
index 1111111..2222222 100644
--- a/README.md
+++ b/README.md
@@ -1,4 +1,5 @@
 # Truss
-Design system.
+A design system.
+Built with Svelte 5.

 ## Install
`;
</script>

<svelte:head><title>Code · Truss UI</title></svelte:head>

<div class="pg">
	<header><h1>Code</h1><a href="/">← Console</a></header>
	<p class="note">A Monaco editor, static code blocks and diffs, all themed from the <code>--tr-*</code> tokens. Toggle the theme or the density in the shell: the editors follow. Monaco loads on demand; until then you see a skeleton.</p>

	<h2>CodeEditor</h2>
	<div class="bar">
		<Switch label="Minimap" bind:checked={minimap} />
		<Switch label="Word wrap" bind:checked={wrap} />
		<span class="grow"></span>
		<Tag size="sm">Ctrl+S saves · Ctrl+Enter runs · Ctrl+M toggles Tab focus</Tag>
	</div>
	<Tabs variant="document" label="Open files" {tabs} bind:value={active} />
	<CodeEditor bind:value={files[active]} path={active} {markers} {completions} {minimap} wordWrap={wrap} height={300} label="Editor for {active}"
		onsave={() => (log = `saved ${active} (${files[active].length} chars)`)} onrun={() => (log = `ran ${active}`)} />
	<p class="mono" aria-live="polite">{log || 'Press Ctrl+S or Ctrl+Enter inside the editor.'}</p>

	<h2>CodeBlock</h2>
	<CodeBlock language="typescript" lineNumbers code={files['app.ts']} label="app.ts" />

	<h2>DiffView</h2>
	<DiffView old={oldText} new={newText} path="src/greet.ts" bind:layout persist="demo-diff" />
	<p class="note">Press <kbd>n</kbd> / <kbd>p</kbd> (or <kbd>F7</kbd>) with the diff focused to move between changes. A <code>git diff</code> patch works too:</p>
	<DiffView {patch} path="README.md" />

	<h2>DiffFiles</h2>
	<DiffFiles files={changed} persist="demo-diff" />

	<h2>DiffEditor</h2>
	<DiffEditor original={oldText} bind:modified path="src/greet.ts" height={260} />

	<h2>MergeView</h2>
	<p class="note">Three-way merge of two edits of the same file. Changes on one side are applied for you; the conflicts are yours to settle with the buttons (or <kbd>n</kbd> / <kbd>p</kbd> to move between them). Leave a side out and pass <code>load={'{'}(side: 'base' | 'ours' | 'theirs') =&gt; Promise&lt;string&gt;{'}'}</code> to assemble whole files lazily. Likewise <code>configureCodeEditor({'{'} autoSurround: 'never' {'}'})</code> sets editor defaults app-wide; a prop on an editor still wins. The "Expand N lines" buttons in diffs carry <code>data-testid="diff-expand"</code>, <code>data-fold</code>, <code>data-lines</code> and a per-fold <code>data-fold-id="diff-expand-&lt;fold&gt;"</code>. MergeView also takes <code>height</code> (<code>'auto'</code>, <code>'fill'</code> or a length), <code>loadAll</code> (one request for all three sides), <code>deletable</code>, <code>binary</code> (keep ours, keep theirs or delete) and <code>deleted="ours" | "theirs"</code> (a modify/delete conflict: only Keep modified or Delete file; <code>deletable={'{'}false{'}'}</code> hides Delete); <code>onresolve</code> reports <code>allResolved</code> and the file's <code>resolution</code>.</p>
	<MergeView base={mergeBase} ours={mergeOurs} theirs={mergeTheirs} path="src/greet.ts" bind:result={merged}
		onresolve={({ resolved, conflicts }) => (mergeStatus = conflicts ? `${resolved} of ${conflicts} conflicts resolved` : 'No conflicts')} />
	<p class="mono" aria-live="polite">{mergeStatus}</p>
	<CodeBlock language="typescript" code={merged} label="Merged result" />
</div>

<style>
	.pg { max-width: 1100px; margin: 0 auto; padding: 24px 16px 80px; }
	header { display: flex; justify-content: space-between; align-items: center; }
	header a { color: var(--tr-primary); font-weight: 600; text-decoration: none; }
	h1 { font-size: var(--tr-text-xl); }
	.note { color: var(--tr-on-surface-variant); }
	.bar { display: flex; gap: 16px; align-items: center; margin-bottom: 8px; }
	.grow { flex: 1; }
	h2 { font-size: var(--tr-text-lg); margin-top: 28px; }
	.mono { font: var(--tr-text-sm) var(--tr-font-mono); color: var(--tr-on-surface-variant); }
</style>
