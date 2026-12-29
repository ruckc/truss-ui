import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown } from '../packages/markdown/src/lib/parse';
import { ATTRS, FIXED, clamp, fixedClass, parseMathML, type MathTree } from '../packages/markdown/src/lib/mathml';
import { texToMathML } from '../packages/markdown/src/lib/tex';
import { BLOCKS, INLINE, MATHML, OFF } from '../tests/math-376-cases';
import * as before from './parse-before-376';

// #376: the pure parts of math: the Markdown parser's math rules, the MathML sanitizer and texToMathML. The browser rendering, CSP and
// accessibility are in tests/math-376.spec.ts, which also replays the case tables of tests/math-376-cases.ts for the merged coverage report.

/** Every element of a tree, depth first. */
const all = (n: MathTree): MathTree[] => [n, ...n.children.flatMap((c) => (typeof c === 'string' ? [] : all(c)))];
const tree = (tex: string, display = false) => {
	const out = texToMathML(tex, display);
	if (!out.tree) throw new Error(out.error);
	return out.tree;
};
const classes = (n: MathTree) => (n.attrs.class ?? '').split(' ');

describe('markdown parser · math', () => {
	it.each(INLINE)('inline %j', (src, nodes) => expect(parseInline(src, { math: true })).toEqual(nodes));
	it.each(BLOCKS)('blocks %j', (src, blocks) => expect(parseMarkdown(src, { math: true })).toEqual(blocks));
	it.each(OFF)('math off: %j is parsed as before', (src, blocks) => {
		expect(parseMarkdown(src)).toEqual(blocks);
		expect(parseMarkdown(src, { math: false })).toEqual(blocks);
	});
});

describe('markdown parser · math: cost and the default', () => {
	// each of these used to scan to the end of the text for every line or opener; 20k lines must stay linear (#376 review)
	const runs: [string, string][] = [
		['\\[ lines', '\\[\n'.repeat(20000)],
		['$$ lines', '$$\n'.repeat(20000)],
		['$$x lines', '$$x\n'.repeat(20000)],
		['\\( lines', '\\(\n'.repeat(20000)],
		['\\( in a line', '\\(a '.repeat(20000)],
		['$ in a line', '$a '.repeat(20000)],
		['$$ in a line', '$$a '.repeat(20000)],
		['table of $', `| a |\n|--|\n${'| $a \\| $$b |\n'.repeat(20000)}`]
	];
	// a quadratic parser takes minutes at 20k lines, so the CI budget (slower, loaded runners) still catches it; cf. #370
	const BUDGET = process.env.CI ? 4000 : 1000;
	it.each(runs)('%s: linear', (_, text) => {
		// the best of three runs, so a busy runner or the first compilation does not count
		const time = () => {
			const t = performance.now();
			parseMarkdown(text, { math: true });
			return performance.now() - t;
		};
		expect(Math.min(time(), time(), time())).toBeLessThan(BUDGET);
		// three runs may each take up to BUDGET before the best one is judged, so vitest's 5 s default could cut a passing case short
	}, 3 * BUDGET + 5000);

	it('math off: the output is what the parser before #376 gives, over fuzzed text', () => {
		const alpha = ['$', '$$', '\\', '\\$', '|', '`', '*', '_', '~', '[', ']', '(', ')', '<', '>', 'http://a.b/', '\n', '\n\n', ' ', 'a', '1', '\\(', '\\)', '\\[', '\\]', '\uE000', '\uE001', '- ', '# ', '> ', '|---|', '```\n', '!', 'www.x.y'];
		let seed = 376;
		const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
		for (let k = 0; k < 3000; k++) {
			let text = '';
			for (let j = 1 + rnd(30); j > 0; j--) text += alpha[rnd(alpha.length)];
			expect(parseMarkdown(text), text).toEqual(before.parseMarkdown(text));
			expect(parseInline(text), text).toEqual(before.parseInline(text));
		}
	});
});

describe('parseMathML', () => {
	it.each(MATHML)('%j', (markup, expected) => {
		if (expected === 'throws') expect(() => parseMathML(markup)).toThrow();
		else expect(parseMathML(markup)).toEqual(expected);
	});

	it('clamp bounds every length to about 30em and keeps small ones', () => {
		expect(clamp('100000em')).toBe('30em');
		expect(clamp('-1e3')).toBe('-1e3');
		expect(clamp('0 0 1000ex 2em')).toBe('0 0 60ex 2em');
		expect(clamp('900px 2cm 30mm 1in 200bp 40pc')).toBe('480px 2cm 30mm 1in 200bp 30pc');
		expect(clamp('-0.5em')).toBe('-0.5em');
		// exponents, upper case and + (#376 review)
		expect(clamp('1e9em -1E9EM +2e3pt')).toBe('30em -30em 360pt');
		expect(clamp('+0.5em 2EM')).toBe('+0.5em 2EM');
		// other units and colours are not lengths it knows
		expect(clamp('-1width 1e9foo #00ff00 50%')).toBe('-1width 1e9foo #00ff00 50%');
	});

	it('every fixed declaration has its own class, drawn by the Math stylesheet', () => {
		const css = readFileSync('packages/markdown/src/lib/Math.svelte', 'utf8');
		expect(new Set(FIXED.map(fixedClass)).size).toBe(FIXED.length);
		for (const decl of FIXED) expect(css, decl).toContain(`.math :global(.${fixedClass(decl)}) { ${decl}; }`);
	});
});

describe('texToMathML', () => {
	it('converts TeX, inline or display', () => {
		const t = tree('v = v_0 + at');
		expect(t.tag).toBe('math');
		expect(t.attrs.display).toBeUndefined();
		expect(tree('v', true).attrs.display).toBe('block');
	});

	it('reports a parse error as its first line, without combining underlines, and never throws', () => {
		expect(texToMathML('\\frac{1}{')).toEqual({ error: "Unexpected end of input in a macro argument, expected '}' at end of input: \\frac{1}{" });
		const caret = texToMathML('x^^');
		expect(caret).toEqual({ error: "Expected group after '^' at position 2" });
		for (const tex of ['\\left( x', '}', '\\begin{foo}', 'x^^', '\\def\\a{\\a}\\a']) {
			const { error } = texToMathML(tex);
			expect(error, tex).toBeTruthy();
			expect(error, tex).not.toMatch(/[\n\u0332]/);
		}
		// a macro loop ends in an error, not a hang
		expect(texToMathML('\\def\\a{\\a}\\a').error).toMatch(/expansions/i);
	});

	it('trust stays off: links, classes, ids, styles and data from the TeX are refused', () => {
		for (const tex of ['\\href{https://x.io}{x}', '\\url{https://x.io}', '\\class{c}{x}', '\\id{i}{x}', '\\style{color:red}{x}', '\\data{a=b}{x}', '\\includegraphics{x.png}']) expect(texToMathML(tex).error, tex).toBeTruthy();
	});

	it('\\label does not leak an id; no element carries an attribute outside the allowlist', () => {
		const t = tree('\\begin{equation}x\\label{body}\\end{equation}', true);
		const els = all(t);
		expect(els.some((e) => 'id' in e.attrs)).toBe(false);
		for (const e of els) for (const a of Object.keys(e.attrs)) expect(ATTRS.has(a), a).toBe(true);
		// \ref renders, as nothing: no link and no id to point to
		expect(JSON.stringify(tree('\\begin{equation}x\\label{eq}\\end{equation} \\ref{eq}', true))).not.toMatch(/href|"id"|#eq/);
	});

	it('only MathML Core elements', () => {
		const t = tree('\\begin{align}a &= \\cancel{b} \\\\ c &= \\fbox{d}\\end{align}', true);
		for (const e of all(t)) expect(['semantics', 'annotation', 'annotation-xml', 'maction', 'menclose', 'span'], e.tag).not.toContain(e.tag);
	});

	it('oversized and far-shifted lengths are bounded', () => {
		const rule = all(tree('\\rule{100000em}{100000em}')).find((e) => e.tag === 'mspace')!;
		expect(rule.attrs).toMatchObject({ width: '30em', height: '30em' });
		const raised = all(tree('\\raisebox{-1000em}{x}')).find((e) => e.tag === 'mpadded')!;
		expect(raised.attrs.voffset).toBe('-30em');
		expect(raised.css).toBe('padding: 0 0 30em 0');
		const pt = all(tree('\\rule{100000pt}{1pt}')).find((e) => e.tag === 'mspace')!;
		expect(pt.attrs.width).toBe('360pt');
		// \kern-500em would pull the rest of the page under the formula: the margin is dropped; a small one is kept
		expect(all(tree('a\\kern-500em b')).map((e) => e.css).filter(Boolean)).toEqual([]);
		expect(all(tree('a\\kern-0.5em b')).map((e) => e.css).filter(Boolean)).toEqual(['margin-left: -0.5em']);
		expect(all(tree('a\\! b')).map((e) => e.css).filter(Boolean)).toEqual(['margin-left: -0.1667em']);
	});

	it('Temml fixed styles become classes; only lengths the author chose stay CSS text', () => {
		const aligned = all(tree('\\begin{aligned} v &= v_0 + at \\\\ \\boxed{F} &= ma \\end{aligned}', true));
		expect(aligned.map((e) => e.css).filter(Boolean)).toEqual([]);
		const tds = aligned.filter((e) => e.tag === 'mtd');
		expect(classes(tds[0])).toEqual(expect.arrayContaining(['tml-right', fixedClass('padding-left: 0em'), fixedClass('padding-right: 0em')]));
		expect(classes(tds[1])).toEqual(expect.arrayContaining(['tml-left', fixedClass('padding-left: 0em'), fixedClass('padding-right: 0em')]));
		const box = aligned.find((e) => classes(e).includes(fixedClass('border: 1px solid')))!;
		expect(classes(box)).toContain(fixedClass('padding: 3pt'));
		// \tag puts the formula in a full-width table with 50% glue cells
		const tagged = all(tree('x \\tag{1}', true));
		expect(tagged.map((e) => e.css).filter(Boolean)).toEqual([]);
		expect(tagged.some((e) => classes(e).includes(fixedClass('width: 100%')))).toBe(true);
		expect(tagged.filter((e) => classes(e).includes(fixedClass('width: 50%')))).toHaveLength(2);
		// lengths the author chose: \fcolorbox's border colour, \arraystretch
		expect(all(tree('\\fcolorbox{red}{blue}{x}')).map((e) => e.css).filter(Boolean)).toEqual(['border: 0.0667em solid #ff0000']);
		expect(all(tree('\\def\\arraystretch{1.5}\\begin{array}{c} a \\end{array}')).some((e) => /padding-top: 1\.29/.test(e.css))).toBe(true);
	});

	it('constant-only declarations never reach the CSSOM: only lengths the author chose do', () => {
		const commands = [
			'\\begin{aligned} a &= b \\\\ c &= d \\end{aligned}', '\\begin{align} a &= b \\\\ c &= d \\end{align}', '\\begin{equation} x \\end{equation}', '\\begin{gather} x \\\\ y \\end{gather}',
			'\\begin{multline} a \\\\ b \\\\ c \\end{multline}', '\\begin{cases} a & b \\\\ c & d \\end{cases}', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}',
			'\\begin{array}{|c|c|} \\hline a & b \\\\ \\hdashline c & d \\\\ \\hline\\hline \\end{array}', '\\begin{array}{c:c} a & b \\end{array}', '\\begin{array}{c||c} a & b \\end{array}',
			'\\begin{smallmatrix} a & b \\end{smallmatrix}', '\\boxed{x}', '\\fbox{x}', '\\colorbox{red}{x}', '\\cancel{x}\\bcancel{y}\\xcancel{z}\\sout{w}', '\\cancelto{0}{x}',
			'\\overline{x}\\underline{y}', '\\vec{F}\\hat{x}\\widehat{xyz}', '\\frac{a}{b}\\dfrac{a}{b}\\tfrac{a}{b}', '\\mathbf{x}\\boldsymbol{\\alpha}', '\\llap{x}\\rlap{y}\\clap{z}',
			'\\begin{CD} A @>a>> B \\\\ @VbVV @AAcA \\\\ C @= D \\end{CD}', '\\xrightarrow[a]{b}', '\\sideset{_a^b}{_c^d}\\sum', '\\begin{subarray}{l} a \\\\ b \\end{subarray}',
			'x \\tag{1}', '\\begin{alignat}{2} a &= b & c &= d \\end{alignat}', '\\begin{split} a &= b \\\\ &= c \\end{split}', '\\reflectbox{x}', '\\phase{x}\\longdiv{x}\\textcircled{a}\\angl{n}',
			'\\bordermatrix{ & a \\cr b & c}', '\\begin{rcases} a \\\\ b \\end{rcases}', '\\begin{dcases} a & b \\end{dcases}', '\\begin{matrix*}[r] a \\end{matrix*}', '\\ce{H2O}', '\\mathrlap{x}'
		];
		for (const tex of commands) expect(all(tree(tex, true)).map((e) => e.css).filter(Boolean), tex).toEqual([]);
	});

	it('automatic equation numbers become mtext.tml-eqn; \\tag keeps its own text', () => {
		const eq = all(tree('\\begin{align} a &= b \\\\ c &= d \\nonumber \\\\ e &= f \\end{align}', true));
		expect(eq.filter((e) => e.tag === 'mtext' && classes(e).includes('tml-eqn'))).toHaveLength(2);
		expect(all(tree('\\begin{equation} x \\end{equation}', true)).filter((e) => classes(e).includes('tml-eqn'))).toHaveLength(1);
		expect(JSON.stringify(tree('x \\tag{A}', true))).toContain('"(A)"');
	});

	it('\\cancel, \\sout and \\fbox are mrows with the menclose class; \\overline keeps its stretchy rule', () => {
		const t = all(tree('\\cancel{a} \\sout{b} \\fbox{c} \\overline{d}'));
		expect(t.filter((e) => classes(e).includes('menclose'))).toHaveLength(3);
		expect(t.filter((e) => classes(e).includes('tml-cancel'))).toHaveLength(2);
		expect(t.find((e) => classes(e).includes('tml-overline'))!.tag).toBe('mover');
	});
});
