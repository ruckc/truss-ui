<script lang="ts">
	// Test-only page (see tests/math-376.spec.ts): served with `style-src 'self' 'nonce-…'` (no 'unsafe-inline'). Renders Math and Markdown with math,
	// including TeX whose Temml output carries `style` attributes (\boxed, aligned columns, \color, \tag), so the test fails on any violation.
	import { setCspNonce } from '#lib';
	import { Markdown } from '@ruckc/truss-markdown';
	import { Math as TeX } from '@ruckc/truss-markdown/math';

	let { data } = $props();
	// svelte-ignore state_referenced_locally
	setCspNonce(data.nonce);
	const aligned = '\\begin{aligned} v &= v_0 + a t \\\\ \\boxed{\\vec{F}} &= m \\vec{a} \\end{aligned}';
	const styled = '\\color{red}{v} = \\colorbox{yellow}{a} t \\quad \\rule{1em}{0.5em} \\tag{1}';
	const md = 'Speed $v = v_0 + at$, so\n\n$$\nx = x_0 + v_0 t + \\tfrac{1}{2} a t^2\n$$\n\n```math\nF = m a\n```';
</script>

<svelte:head>
	<meta property="csp-nonce" {...{ nonce: data.nonce }} />
</svelte:head>

<div data-testid="math-csp">
	<p>Inline: <TeX tex={'x = x_0 + v_0 t'} /> and <TeX tex={'\\frac{1}{'} /></p>
	<TeX tex={aligned} display data-testid="aligned" />
	<TeX tex={styled} display data-testid="styled" />
	<Markdown text={md} math={TeX} />
</div>
