// #376: the cases of the pure math functions (the Markdown parser's math rules and parseMathML), in one table. tests-jsdom/math-376.test.ts
// checks them with vitest; tests/math-376.spec.ts replays them in the browser bundle, so the merged coverage report counts them too.
// Plain data only: this file is imported by both runners.

const t = (value: string) => ({ type: 'text', value });
const m = (tex: string, display = false) => ({ type: 'math', tex, display });
const br = { type: 'br' };
const para = (...children: unknown[]) => [{ type: 'paragraph', children }];
const code = (value: string) => ({ type: 'code', value });
const em = (...children: unknown[]) => ({ type: 'em', children });
const strong = (...children: unknown[]) => ({ type: 'strong', children });
const link = (href: string, ...children: unknown[]) => ({ type: 'link', href, children });

/** `parseInline(src, { math: true })`: [source, nodes, what it shows]. */
export const INLINE: [string, unknown[], string][] = [
	['$x$', [m('x')], 'inline math'],
	['a $x^2$ b', [t('a '), m('x^2'), t(' b')], 'inline math in text'],
	['$5 and $10', [t('$5 and $10')], 'prices are not math'],
	['$5/$6', [t('$5/$6')], 'a closing $ followed by a digit'],
	['$ x$', [t('$ x$')], 'an opening $ followed by a space'],
	['$x $', [t('$x $')], 'a closing $ after a space'],
	['cost: 5$', [t('cost: 5$')], 'a lone dollar'],
	['a $', [t('a $')], 'a dollar at the end'],
	['$x', [t('$x')], 'no closer'],
	['$a\\$b$', [m('a\\$b')], 'an escaped dollar inside math'],
	['$\\$', [t('$$')], 'no closer: the escape still applies'],
	['\\$x\\$', [t('$x$')], 'escaped dollars'],
	['\\*a\\* \\$', [t('*a* $')], 'other escapes'],
	['so $$ v = at $$ ok', [t('so '), m('v = at', true), t(' ok')], 'display math within a line'],
	['$$a$b$$', [m('a$b', true)], 'a single $ inside display math'],
	['$$a\\$$$', [m('a\\$', true)], 'an escaped dollar before the closing $$'],
	['$$a\\$$', [t('$'), m('a\\$')], 'the only $$ after the opener is escaped: no display math (#376 review); the second $ opens inline math'],
	['$$ $$', [t('$$ $$')], 'empty display math'],
	['$$$$', [t('$$$$')], 'empty display math, no space'],
	['$$x', [t('$$x')], 'unterminated display math'],
	['$$x$', [t('$'), m('x')], 'no closing $$: the second $ opens inline math'],
	['\\(x + 1\\)', [m('x + 1')], '\\(…\\) is inline math'],
	['a \\[ E = mc^2 \\] b', [t('a '), m('E = mc^2', true), t(' b')], '\\[…\\] is display math'],
	['\\(a\\\\)b\\)', [m('a\\\\)b')], 'an escaped backslash before ) does not close \\(…\\)'],
	['\\(x', [t('(x')], 'an unclosed \\( stays an escaped paren'],
	['\\( \\)', [t('( )')], 'empty \\(…\\) stays escaped parens'],
	['\\[x', [t('[x')], 'an unclosed \\[ stays an escaped bracket'],
	['\\(5 and $10\\)', [m('5 and $10')], 'dollars inside \\(…\\)'],
	['$\\text{costs $5}$', [t('$\\text{costs '), m('5}')], 'as in Pandoc, the first $ decides, even in \\text (here after a space: not a closer)'],
	['$\\text{a$b}$', [m('\\text{a'), t('b}$')], 'as in Pandoc, a $ in \\text splits the formula'],
	['$\\text{costs \\$5}$', [m('\\text{costs \\$5}')], 'an escaped $ in \\text'],
	['*the product $a*b$ is*', [em(t('the product '), m('a*b'), t(' is'))], 'math takes precedence over emphasis'],
	['**$x$** *$y$* ~~$z$~~', [strong(m('x')), t(' '), em(m('y')), t(' '), { type: 'del', children: [m('z')] }], 'math inside other inline nodes'],
	['$a `b$ c`', [m('a `b'), t(' c`')], 'math that starts first wins over a code span'],
	['`$x$` $y$', [code('$x$'), t(' '), m('y')], 'a code span that starts first keeps its dollars'],
	['`a $b` c$', [code('a $b'), t(' c$')], 'a code span that starts first keeps its dollar'],
	['$`x`$', [m('`x`')], 'backticks inside math'],
	['[$a$](https://x.io)', [link('https://x.io', m('a'))], 'math in link text'],
	['[pay](https://x.io/$a$b)', [link('https://x.io/$a$b', t('pay'))], 'math-looking text in a link target stays the target'],
	['![$a$](https://x.io/i.png)', [link('https://x.io/i.png', t('$a$'))], 'image alt text keeps its source'],
	['see https://x.io/$a$ now', [t('see '), link('https://x.io/', t('https://x.io/')), m('a'), t(' now')], 'a bare URL ends at math'],
	['<https://x.io/$a$b>', [t('<https://x.io/'), m('a'), t('b>')], 'an angle autolink cannot hold math: text'],
	['`\uE0000\uE001` \uE000 $x$', [code('\uE0000\uE001'), t(' \uE000 '), m('x')], 'private-use markers in the input stay text'],
	['\\\uE0000\uE001 $x$', [t('\\\uE0000\uE001 '), m('x')], 'an escaped marker stays text'],
	['<https://a.b/$a>b$>', [t('<https://a.b/'), m('a>b'), t('>')], 'an angle autolink ends at math: not a link (#376 review)'],
	['https://a.b/$x y$ tail', [link('https://a.b/', t('https://a.b/')), m('x y'), t(' tail')], 'a bare URL ends at math (#376 review)'],
	['<https://a.b/\u0001>', [t('<https://a.b/\u0001>')], 'with math on, an autolink address is checked again'],
	['see https://a.b/\u0001x', [t('see https://a.b/\u0001x')], 'with math on, a bare URL is checked again']
];

/** `parseMarkdown(src, { math: true })`: [source, blocks, what it shows]. */
export const BLOCKS: [string, unknown[], string][] = [
	['$$x = 1$$', [{ type: 'math', tex: 'x = 1' }], 'a one-line block'],
	['  $$ x $$  ', [{ type: 'math', tex: 'x' }], 'indented, with spaces'],
	['$$\nx = 1\ny = 2\n$$\nafter', [{ type: 'math', tex: 'x = 1\ny = 2' }, { type: 'paragraph', children: [t('after')] }], 'a block over lines'],
	['$$ a\nb $$', [{ type: 'math', tex: 'a\nb' }], 'opener and closer with TeX on their lines'],
	['\\[\nx\n\\]', [{ type: 'math', tex: 'x' }], 'a \\[…\\] block'],
	['\\[ x \\]', [{ type: 'math', tex: 'x' }], 'a one-line \\[…\\] block'],
	['\\[x\\] text', para(m('x', true), t(' text')), 'text after \\]: display math in a paragraph'],
	['$$\na\\$$\n$$', [{ type: 'math', tex: 'a\\$$' }], 'the closer is the first $$ that is not escaped (#376 review)'],
	['$$a\\$$', para(t('$'), m('a\\$')), 'an escaped closer: not a block'],
	['```math\nF = ma\n```\n~~~Math\nx\n~~~', [{ type: 'math', tex: 'F = ma' }, { type: 'math', tex: 'x' }], 'math fences'],
	['$$\nx\n\ny', [{ type: 'paragraph', children: [t('$$'), br, t('x')] }, { type: 'paragraph', children: [t('y')] }], 'unterminated: the rest is not swallowed'],
	['$$\nx', para(t('$$'), br, t('x')), 'unterminated at the end'],
	['$$\n$$', para(t('$$'), br, t('$$')), 'empty'],
	['$$a$$ and $$b$$', para(m('a', true), t(' and '), m('b', true)), 'two formulas on a line'],
	['$$a$$ text', para(m('a', true), t(' text')), 'text after the closer'],
	['$$\na $$ b\n$$', para(m('a', true), t(' b'), br, t('$$')), 'text after the closer, over a line break'],
	['    $$x$$', para(m('x', true)), 'indented four spaces'],
	['Speed $a +\nb$ here', para(t('Speed '), m('a +\nb'), t(' here')), 'inline math over a soft line break (#376 review)'],
	['$a\n\nb$', [{ type: 'paragraph', children: [t('$a')] }, { type: 'paragraph', children: [t('b$')] }], 'but not over a blank line'],
	['one\ntwo $x$', para(t('one'), br, t('two '), m('x')), 'line breaks are kept around math'],
	['We have\n$$\nx\n$$\nso', [{ type: 'paragraph', children: [t('We have')] }, { type: 'math', tex: 'x' }, { type: 'paragraph', children: [t('so')] }], 'a block interrupts a paragraph'],
	['a\n$$b$$ c', para(t('a'), br, m('b', true), t(' c')), 'a $$ line that is not a block stays in the paragraph'],
	['| v |\n|--|\n| $at$ |\n$$x$$', [{ type: 'table', align: [null], head: [[t('v')]], rows: [[[m('at')]]] }, { type: 'math', tex: 'x' }], 'a block interrupts a table'],
	['| a | b |\n|--|--|\n| $|x|$ | $\\|v\\|$ |', [{ type: 'table', align: [null, null], head: [[t('a')], [t('b')]], rows: [[[m('|x|')], [m('\\|v\\|')]]] }], 'pipes inside math in table cells (#376 review)'],
	['| $|x|$ | \\(|y|\\) |\n|--|--|', [{ type: 'table', align: [null, null], head: [[m('|x|')], [m('|y|')]], rows: [] }], 'pipes in math in a header row'],
	['| p | q |\n|--|--|\n| $5 | $10 |', [{ type: 'table', align: [null, null], head: [[t('p')], [t('q')]], rows: [[[t('$5')], [t('$10')]]] }], 'prices in cells still split'],
	['- $a$\n  $$\n  b\n  $$', [{ type: 'list', ordered: false, start: 1, items: [{ type: 'listItem', children: [m('a')], blocks: [{ type: 'math', tex: 'b' }] }] }], 'math in a list'],
	['> $$x$$\n> $y$', [{ type: 'blockquote', children: [{ type: 'math', tex: 'x' }, { type: 'paragraph', children: [m('y')] }] }], 'math in a quote'],
	['# $E = mc^2$', [{ type: 'heading', level: 1, children: [m('E = mc^2')] }], 'math in a heading'],
	['`a $x\nb` c$', para(t('`a '), m('x\nb` c')), 'a code span does not run over a line break, as inline reads it (#376 review)'],
	['`a $x\nb$ c`', para(code('a $x\nb$ c')), 'math over a line break, inside a code span on one line'],
	['$$\n$$\n$$', para(t('$$'), br, t('$$'), br, t('$$')), 'openers without TeX'],
	['\\[\n\\[\nx\n\\]', [{ type: 'math', tex: '\\[\nx' }], 'the first opener takes the lines up to the closer'],
];

/** `parseMarkdown(src)` with math off: exactly what it was before #376. */
export const OFF: [string, unknown[]][] = [
	['$x$ \\$ $$y$$', para(t('$x$ \\$ $$y$$'))],
	['\\(x\\) \\[y\\]', para(t('(x) [y]'))],
	['*the product $a*b$ is*', para(em(t('the product $a')), t('b$ is*'))],
	['$$\nx\n$$', para(t('$$'), br, t('x'), br, t('$$'))],
	['```math\nF\n```', [{ type: 'code', lang: 'math', text: 'F' }]],
	['| $|x|$ |\n|--|--|--|', [{ type: 'table', align: [null, null, null], head: [[t('$')], [t('x')], [t('$')]], rows: [] }]],
	['`\uE0000\uE001`', para(code('\uE0000\uE001'))]
];

const node = (tag: string, attrs: Record<string, string> = {}, children: unknown[] = [], css = '') => ({ tag, attrs, css, children });

/** `parseMathML(markup)`: [markup, tree, or the message it throws, what it shows]. */
export const MATHML: [string, unknown, string][] = [
	[
		'<math display="block" class="tml-display"><mrow><mi mathvariant="normal">&lt;x&amp;&quot;&#x27;&#39;&gt;</mi><mo stretchy="false">&amp;</mo></mrow></math>',
		node('math', { display: 'block', class: 'tml-display' }, [node('mrow', {}, [node('mi', { mathvariant: 'normal' }, [`<x&"''>`]), node('mo', { stretchy: 'false' }, ['&'])])]),
		'elements, text and attributes, entities decoded'
	],
	[
		'<math style="display:block math;"><mi style="color:#ff0000;">x</mi><mrow mathbackground="#ff0000" style="padding:0.3em;"><mtext style="background-color: blue; ;junk; COLOR: green">a</mtext></mrow><mi mathcolor="blue" style="color:red">y</mi></math>',
		node('math', {}, [node('mi', { mathcolor: '#ff0000' }, ['x']), node('mrow', { mathbackground: '#ff0000', class: 'tml-s-padding-0-3em' }, [node('mtext', { mathbackground: 'blue', mathcolor: 'green' }, ['a'])]), node('mi', { mathcolor: 'blue' }, ['y'])]),
		'colours become attributes (a written one wins), fixed declarations classes, the root display is dropped'
	],
	[
		'<math><mtd class="tml-right" style="padding-left:0em;padding-right:0.4em;display:none;padding-top:1.3ex"></mtd></math>',
		node('math', {}, [node('mtd', { class: 'tml-right tml-s-padding-left-0em tml-s-padding-right-0-4em' }, [], 'display: none; padding-top: 1.3ex')]),
		'other declarations stay CSS text; display is only dropped on the root'
	],
	[
		'<math xmlns="http://www.w3.org/1998/Math/MathML" onclick="alert(1)" id="x"><mtr id="body" data-x="1" href="javascript:alert(1)" xlink:href="x" src="x" ONLOAD="x" tabindex="0" role="button" aria-hidden="true" aria-label="ok"></mtr></math>',
		node('math', {}, [node('mtr', { 'aria-label': 'ok' })]),
		'only allowed attributes: no id (\\label), handler, link, data, tabindex or role'
	],
	[
		'<math><mspace width="100000em" height="-2000pt" depth="9in"></mspace><mpadded voffset="-1000em" lspace="-1width" style="padding:0 0 1000em 0"></mpadded><mrow style="margin-left:-500em"></mrow><mrow style="margin-left:-0.5em;margin-right:-2em"></mrow><mspace width="10px"></mspace></math>',
		node('math', {}, [
			node('mspace', { width: '30em', height: '-360pt', depth: '5in' }),
			node('mpadded', { voffset: '-30em', lspace: '-1width' }, [], 'padding: 0 0 30em 0'),
			node('mrow'),
			node('mrow', {}, [], 'margin-left: -0.5em'),
			node('mspace', { width: '10px' })
		]),
		'lengths are bounded to about 30em; far negative margins are dropped'
	],
	[
		'<math><semantics><mrow><mi>x</mi></mrow><annotation encoding="application/x-tex">x <b>y</b></annotation><annotation-xml encoding="text/html"><div><img src="x"></img></div></annotation-xml></semantics><maction actiontype="toggle"><mi>a</mi></maction></math>',
		node('math', {}, [node('mrow', {}, [node('mi', {}, ['x'])]), node('mi', {}, ['a'])]),
		'semantics and maction are unwrapped; annotations are dropped with their content'
	],
	[
		'<math><mpadded width="1e9em" height="2EM" depth="+9in" voffset="-1E3pt" lspace="-0.5width" style="padding-top:1e9em;margin-left:-1e9EM;width:calc(1em * 1e9);height:url(x);padding-left:5foo;padding-bottom:2EM;margin-right:-50%;border:0.0667em solid #00ff00"></mpadded></math>',
		node('math', {}, [node('mpadded', { width: '30em', height: '2EM', depth: '5in', voffset: '-360pt', lspace: '-0.5width' }, [], 'padding-top: 30em; padding-bottom: 2EM; border: 0.0667em solid #00ff00')]),
		'exponents, upper-case units and + are bounded; functions, unknown units and far negative margins are dropped (#376 review)'
	],
	[
		'<math><menclose notation="updiagonalstrike" class="x"><mi>a</mi><mrow class="tml-cancel upstrike"></mrow></menclose><mtd><mtext><span class="tml-eqn"></span></mtext></mtd><a href="https://x.io"><mi>b</mi></a></math>',
		node('math', {}, [
			node('mrow', { notation: 'updiagonalstrike', class: 'x menclose' }, [node('mi', {}, ['a']), node('mrow', { class: 'tml-cancel upstrike' })]),
			node('mtd', {}, [node('mtext', { class: 'tml-eqn' })]),
			node('mi', {}, ['b'])
		]),
		'menclose becomes an mrow; an equation number becomes a class of its mtext; other elements are unwrapped'
	],
	...['', 'x', '<mrow></mrow>', '<math></math><math></math>', '<math>', '<math></mrow></math>', '</math>', '<math><</math>', '<math></math>tail', '<math><mi a=1></mi></math>'].map(
		(bad): [string, unknown, string] => [bad, 'throws', `throws on ${JSON.stringify(bad)}`]
	)
];
