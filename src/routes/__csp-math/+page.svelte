<script lang="ts">
	// Test-only page (see tests/math-376.spec.ts): served with `style-src 'self' 'nonce-…'` (no 'unsafe-inline'). Renders TeX and Markdown with math,
	// including TeX whose Temml output carries `style` attributes (\boxed, aligned columns, \color, \tag, \raisebox), so the test fails on any
	// violation, and a formula that changes after hydration (`\boxed{x}` to `x`), so the test sees the old declarations go.
	import { setCspNonce } from '#lib';
	import { Markdown } from '@ruckc/truss-markdown';
	import { TeX } from '@ruckc/truss-markdown/math';
	import { MarkdownEditor } from '@ruckc/truss-markdown/editor';

	let { data } = $props();
	// svelte-ignore state_referenced_locally
	setCspNonce(data.nonce);
	const aligned = '\\begin{aligned} v &= v_0 + a t \\\\ \\boxed{\\vec{F}} &= m \\vec{a} \\end{aligned}';
	const styled = '\\color{red}{v} = \\colorbox{yellow}{a} t \\quad \\rule{1em}{0.5em} \\raisebox{0.5em}{h} \\cancel{c} \\tag{1}';
	const numbered = '\\begin{align} x &= x_0 + v_0 t \\\\ v &= v_0 + a t \\end{align}';
	const md = 'Speed $v = v_0 + at$, so\n\n$$\nx = x_0 + v_0 t + \\tfrac{1}{2} a t^2\n$$\n\n```math\nF = m a\n```';
	// automatic numbers: each Markdown message and each formula outside Markdown starts from (1)
	const numberedMd = '```math\n\\begin{align} a &= b \\\\ c &= d \\end{align}\n```';
	let live = $state('\\boxed{a \\kern-0.5em b}');
</script>

<svelte:head>
	<meta property="csp-nonce" {...{ nonce: data.nonce }} />
</svelte:head>

<div data-testid="math-csp">
	<p>Inline: <TeX tex={'x = x_0 + v_0 t'} /> and <TeX tex={'\\frac{1}{'} /></p>
	<TeX tex={aligned} display data-testid="aligned" />
	<TeX tex={styled} display data-testid="styled" />
	<TeX tex={numbered} display data-testid="numbered" />
	<TeX tex={'\\begin{align} E &= mc^2 \\\\ p &= mv \\end{align}'} display data-testid="numbered-2" />
	<p><TeX tex={live} data-testid="live" /> <button type="button" onclick={() => (live = 'x')}>Plain x</button></p>
	<Markdown text={md} math={TeX} />
	<MarkdownEditor label="Body" value="**bold** text" preview="split" autosize maxRows={10} />
	<div data-testid="md-a"><Markdown text={numberedMd} math={TeX} /></div>
	<div data-testid="md-b"><Markdown text={numberedMd} math={TeX} /></div>
</div>
