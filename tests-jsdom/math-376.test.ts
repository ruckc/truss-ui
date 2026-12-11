import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown } from '../packages/markdown/src/lib/parse';
import { ATTRS, FIXED, clamp, fixedClass, parseMathML, type MathTree } from '../packages/markdown/src/lib/mathml';
import { texToMathML } from '../packages/markdown/src/lib/tex';
import { BLOCKS, INLINE, MATHML, OFF } from '../tests/math-376-cases';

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
