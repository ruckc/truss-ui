<script lang="ts">
	import { Slider, Switch } from '@ruckc/truss-ui';
	import { Markdown } from '@ruckc/truss-markdown';
	import { TeX } from '@ruckc/truss-markdown/math';

	// kinematics with constant acceleration: the global Math is still Math, because the component is imported as TeX
	let v0 = $state(4);
	let a = $state(2);
	let t = $state(3);
	let block = $state(true);
	const x = $derived(v0 * t + 0.5 * a * t * t);
	const v = $derived(v0 + a * t);
	const stop = $derived(a < 0 ? -v0 / a : Infinity);
	const fmt = (n: number) => String(Math.round(n * 100) / 100);

	const reply = `A ball leaves the ground at $v_0 = 12\\,\\mathrm{m/s}$, straight up, with $g = 9.8\\,\\mathrm{m/s^2}$.

Its height after $t$ seconds is

$$
y(t) = v_0 t - \\tfrac{1}{2} g t^2
$$

It stops rising when $v = v_0 - g t = 0$, so $t_{\\text{top}} = v_0 / g \\approx 1.22\\,\\mathrm{s}$, and

\`\`\`math
\\begin{aligned}
y_{\\max} &= \\frac{v_0^2}{2g} \\\\
          &\\approx 7.35\\,\\mathrm{m}
\\end{aligned}
\`\`\`

A launcher costs $5 and a ball $10: prices stay text. Write \\$ for a literal dollar.`;

	const code = `<script lang="ts">
  import { TeX } from '@ruckc/truss-markdown/math'; // also exported as Math, which would hide the global Math
<\/script>

<TeX tex={'x = x_0 + v_0 t + \\\\tfrac{1}{2} a t^2'} />                 <!-- inline -->
<TeX tex={'v^2 = v_0^2 + 2 a \\\\Delta x'} display />                    <!-- display (block) -->
<TeX tex={\`x = \${x}\\\\,\\\\mathrm{m}\`} label={\`x equals \${x} metres\`} /> <!-- your own accessible name -->`;

	const md = `<Markdown text={reply} math={TeX} />   <!-- $…$, $$…$$ and \`\`\`math fences; off without math -->`;
</script>

<h2>Recipe: kinematics</h2>
<p>
	The equations of motion with constant acceleration, computed live. Each formula is TeX converted to native MathML by Temml: it renders on the server, needs no web font and no
	<code>style</code> attribute, and a screen reader reads it as math. The values below are plain numbers formatted with the global <code>Math</code>, which is why the component
	is imported as <code>TeX</code>.
</p>
<div class="demo">
	<div class="opts">
		<Slider bind:value={v0} min={-10} max={10} step={1} label="Initial speed v₀ (m/s)" />
		<Slider bind:value={a} min={-5} max={5} step={0.5} label="Acceleration a (m/s²)" />
		<Slider bind:value={t} min={0} max={10} step={0.5} label="Time t (s)" />
		<Switch bind:checked={block} label="Display math" />
	</div>
	<p>Position, from <TeX tex={'x_0 = 0'} />:</p>
	<TeX tex={`x = v_0 t + \\tfrac{1}{2} a t^2 = ${fmt(v0)} \\cdot ${fmt(t)} + \\tfrac{1}{2} \\cdot ${fmt(a)} \\cdot ${fmt(t)}^2 = ${fmt(x)}\\,\\mathrm{m}`} display={block} label={`x equals ${fmt(x)} metres`} />
	<p>Speed:</p>
	<TeX tex={`v = v_0 + a t = ${fmt(v)}\\,\\mathrm{m/s}`} display={block} />
	<p>
		Without time: <TeX tex={`v^2 = v_0^2 + 2 a \\Delta x = ${fmt(v * v)}\\,\\mathrm{m^2/s^2}`} />.
		{#if Number.isFinite(stop) && stop > 0}It comes to rest at <TeX tex={`t = -v_0 / a = ${fmt(stop)}\\,\\mathrm{s}`} />.{/if}
	</p>
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: math in Markdown</h2>
<p>
	Pass <code>TeX</code> as <code>math</code> and <code>Markdown</code> renders <code>$…$</code> and <code>\(…\)</code> as inline math, <code>$$…$$</code> and <code>\[…\]</code> as display
	math (a block of its own, over several lines if needed) and <code>```math</code> fences as display math. A price such as “$5 and $10” stays text: an opening <code>$</code> is followed
	by a non-space and a closing one follows a non-space and is not followed by a digit. <code>\$</code> is a literal dollar. Math is read before emphasis and code spans, may run over a
	line break and keeps its pipes in a table cell (<code>$|v|$</code>). As in Pandoc, the first closing <code>$</code> ends a formula, even inside <code>\text&#123;…&#125;</code>: write
	<code>\$</code> there or use <code>\(…\)</code>. Without <code>math</code>, nothing changes and Temml is never loaded.
</p>
<div class="demo"><Markdown text={reply} math={TeX} /></div>
<pre><code>{md}</code></pre>

<h2>Recipe: bad TeX</h2>
<p>A formula that does not parse never throws: it shows its source in the danger colour, with the reason as a tooltip, and a screen reader hears “Invalid TeX” first.</p>
<div class="demo"><p>Missing brace: <TeX tex={'\\frac{1}{'} /></p></div>

<style>
	.demo { display: flex; flex-direction: column; gap: 8px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.demo p { margin: 0; }
	.opts { display: flex; gap: 16px; flex-wrap: wrap; align-items: end; }
</style>
