/**
 * Turns the MathML markup Temml writes into a plain tree that `MathNode.svelte` draws with Svelte elements, so no HTML string reaches
 * the page (no raw HTML insertion) and nothing outside MathML gets through. Dependency-free: `tex.ts` is the only module that names Temml.
 *
 * - Only MathML Core elements are kept. `annotation` and `annotation-xml` are dropped with their content (an annotation could carry HTML),
 *   and any other element (`semantics`, `maction`) is replaced by its children, except that Temml's `<span class="tml-eqn">` (an automatic equation number) becomes the `tml-eqn` class of its `<mtext>`.
 *   `menclose`, which MathML Core lacks, becomes an `mrow` with the `menclose` class: the stylesheet draws `\cancel` and `\fbox` the
 *   same way in every engine.
 * - Only the presentation attributes Temml writes are kept ({@link ATTRS}): no `id` (`\label` would set one), no event handler, no link.
 * - Lengths are bounded ({@link clamp}), far negative margins and declarations with functions or unknown units dropped. Several small
 *   negative kerns can still add up: the component clips the formula to its box, which is what keeps it off the rest of the page.
 * - `style` attributes never reach the markup, which a Content-Security-Policy without `style-src 'unsafe-inline'` would block (#251):
 *   `color` and `background-color` become MathML's own `mathcolor` and `mathbackground` attributes, `display` on the root is implied
 *   by `display="block"`, Temml's fixed declarations ({@link FIXED}: column padding, rules, the frame of `\boxed`) become classes of the
 *   component's stylesheet, so the server's first paint is right, and only lengths the author chose (`\raisebox`, `\kern`, `\fcolorbox`,
 *   `\arraystretch`) are kept in `css`, which the component applies through the CSSOM in the browser.
 */

/** One MathML element: its tag, its attributes, the declarations left from its `style` (applied through the CSSOM) and its children. */
export type MathTree = { tag: string; attrs: Record<string, string>; css: string; children: (MathTree | string)[] };

/** The MathML Core elements Temml writes, plus `menclose` (drawn as an `mrow`) and `mlabeledtr`. */
const TAGS = new Set(
	'math menclose merror mfrac mi mlabeledtr mmultiscripts mn mo mover mpadded mphantom mprescripts mroot mrow ms mspace msqrt mstyle msub msubsup msup mtable mtd mtext mtr munder munderover none'.split(' ')
);
/** The attributes that are copied: MathML presentation attributes, `class` and `aria-label`. Anything else (`id`, `href`, `on*`) is dropped. */
export const ATTRS = new Set(
	'display class mathvariant mathcolor mathbackground mathsize width height depth voffset lspace rspace stretchy fence separator form largeop movablelimits symmetric minsize maxsize accent accentunder notation scriptlevel displaystyle columnalign rowalign columnspan rowspan rowspacing columnspacing linethickness linebreak aria-label'.split(' ')
);
/** The largest length in each unit, about 30em: what `\rule`, `\kern`, `\raisebox` and the like may reach. */
const LIMIT: Record<string, number> = { em: 30, ex: 60, pt: 360, bp: 360, px: 480, pc: 30, mm: 127, cm: 12.7, in: 5 };
/** A margin may pull back by at most this share of {@link LIMIT}: 1em, so `\!`, `\kern-1em` and `\hspace{-1em}` keep working. */
const MARGIN = 1 / 30;
/** A number with its unit (`-1e3EM`, `+2pt`, `50%`, `-1width`); not the digits of a colour (`#00ff00`). */
const LENGTH = /(?<![\w#.])([+-]?)(\d*\.?\d+(?:e[+-]?\d+)?)([a-z%]+)/gi;
/** Bounds every length in `value` to {@link LIMIT}, keeping its sign; other units (MathML's `width` of `lspace="-1width"`) are kept. */
export const clamp = (value: string) =>
	value.replace(LENGTH, (s, sign: string, n: string, unit: string) => {
		const max = LIMIT[unit.toLowerCase()];
		return max !== undefined && +n > max ? `${sign === '-' ? '-' : ''}${max}${unit.toLowerCase()}` : s;
	});
/** Whether a CSS value is plain: no function (`calc()`, `url()`) and only lengths in known units or percentages. */
const plain = (value: string) => !value.includes('(') && [...value.matchAll(LENGTH)].every(([, , , unit]) => unit === '%' || unit.toLowerCase() in LIMIT);
/** Whether a margin pulls back by more than {@link MARGIN} of the limit (any negative percentage does). */
const farBack = (value: string) => [...value.matchAll(LENGTH)].some(([, sign, n, unit]) => sign === '-' && (unit === '%' || +n > LIMIT[unit.toLowerCase()] * MARGIN));

/**
 * The declarations Temml writes with fixed values (`prop: value`), each drawn by a class of the component's stylesheet ({@link fixedClass})
 * instead of the CSSOM. Collected from Temml's environments, boxes, rules, laps and arrows.
 */
export const FIXED: readonly string[] = [
	'padding: 0',
	'padding: 3pt',
	'padding: 0.3em',
	'padding: 0.5ex 0.1em 0 0',
	'border: 1px solid',
	...['left', 'right', 'top', 'bottom'].flatMap((side) => [['0.06em', 'solid'], ['0.06em', 'dashed'], ['0.15em', 'double']].map(([width, line]) => `border-${side}: ${width} ${line}`)),
	...['left', 'right'].flatMap((side) => ['0em', '0.0400em', '0.1389em', '0.25em', '0.4em', '1em', '0pt', '5.9776pt'].map((v) => `padding-${side}: ${v}`)),
	'padding-right: 0.2em',
	'padding-top: 0',
	'padding-bottom: 0',
	'width: 100%',
	'width: 90%',
	'width: 50%',
	'width: 7.5%',
	'height: 1em',
	'text-align: left',
	'math-depth: 0',
	'math-depth: 2',
	'font-weight: bold',
	'font-weight: normal',
	'position: absolute',
	'position: relative',
	'left: 0.1em',
	'right: 0',
	'bottom: 0',
	'display: flex',
	'justify-content: center',
	'transform: scaleX(-1)',
	'white-space: pre-line'
];
/** The class that draws a {@link FIXED} declaration: `padding-left: 0.4em` is `tml-s-padding-left-0-4em`. */
export const fixedClass = (decl: string) => `tml-s-${decl.replace(/[^a-z0-9]+/gi, '-').replace(/-$/, '')}`;
const FIXED_CLASS = new Map(FIXED.map((d) => [d, fixedClass(d)]));

const TOKEN = /<\/([\w-]+)>|<([\w-]+)((?:\s+[\w:-]+=(?:"[^"]*"|'[^']*'))*)\s*>|([^<]+)/y;
/** Elements dropped with everything in them. */
const DROP = new Set(['annotation', 'annotation-xml']);
const ATTR = /([\w:-]+)=(?:"([^"]*)"|'([^']*)')/g;
const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#x27': "'", '#39': "'" };
const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|#x27|#39);/g, (_, e: string) => ENTITY[e]);
/** `style` declarations that MathML has an attribute for. */
const AS_ATTR: Record<string, string> = { color: 'mathcolor', 'background-color': 'mathbackground' };

const addClass = (node: MathTree, name: string) => (node.attrs.class = node.attrs.class ? `${node.attrs.class} ${name}` : name);

/** Splits a `style` value into the MathML attributes it maps to (set on `node.attrs` unless already there), classes, and the rest, as CSS text. */
function styles(node: MathTree, style: string): void {
	const rest: string[] = [];
	for (const decl of style.split(';')) {
		const i = decl.indexOf(':');
		if (i < 1) continue;
		const prop = decl.slice(0, i).trim().toLowerCase();
		const value = decl.slice(i + 1).trim();
		const attr = AS_ATTR[prop];
		const fixed = FIXED_CLASS.get(`${prop}: ${value}`);
		if (attr) node.attrs[attr] ??= value;
		else if (fixed) addClass(node, fixed);
		// the root's `display: block math` is what `display="block"` already gives; a far negative margin would pull the formula out of its
		// box; a function or an unknown unit is not something Temml writes for a length the author chose
		else if (!(node.tag === 'math' && prop === 'display') && !(prop.startsWith('margin') && farBack(value)) && plain(value)) rest.push(`${prop}: ${clamp(value)}`);
	}
	node.css = rest.join('; ');
}

/**
 * Parses MathML markup (as `temml.renderToString` writes it: no comments, no self-closing tags, quoted attribute values) into a
 * {@link MathTree} rooted at `<math>`. Throws when the markup is not one well-formed `<math>` element.
 */
export function parseMathML(markup: string): MathTree {
	const root: MathTree = { tag: '#root', attrs: {}, css: '', children: [] };
	// the open elements, innermost last; an element that is not MathML is pushed with its parent's node, so its children go to the parent
	const stack: { node: MathTree; tag: string }[] = [{ node: root, tag: '#root' }];
	TOKEN.lastIndex = 0;
	let m: RegExpExecArray | null;
	while (TOKEN.lastIndex < markup.length && (m = TOKEN.exec(markup))) {
		const top = stack[stack.length - 1];
		const [, close, open, attrs, text] = m;
		if (text !== undefined) top.node.children.push(unescape(text));
		else if (close !== undefined) {
			if (stack.length === 1 || top.tag !== close) throw new Error(`unexpected </${close}>`);
			stack.pop();
		} else if (TAGS.has(open)) {
			const node: MathTree = { tag: open === 'menclose' ? 'mrow' : open, attrs: {}, css: '', children: [] };
			let style = '';
			for (const [, name, dq, sq] of attrs.matchAll(ATTR)) {
				const value = dq ?? sq;
				if (name === 'style') style = unescape(value);
				else if (ATTRS.has(name)) node.attrs[name] = name === 'class' || name === 'aria-label' ? unescape(value) : clamp(unescape(value));
			}
			if (open === 'menclose') addClass(node, 'menclose');
			styles(node, style);
			top.node.children.push(node);
			stack.push({ node, tag: open });
		} else if (DROP.has(open)) {
			// its content goes to a node that is not in the tree
			stack.push({ node: { tag: open, attrs: {}, css: '', children: [] }, tag: open });
		} else {
			// Temml's automatic equation number: the stylesheet counts `mtext.tml-eqn`
			if (/\bclass="tml-eqn"/.test(attrs) && top.node.tag === 'mtext') addClass(top.node, 'tml-eqn');
			stack.push({ node: top.node, tag: open });
		}
	}
	const [math] = root.children;
	if (TOKEN.lastIndex !== markup.length || stack.length !== 1 || root.children.length !== 1 || typeof math === 'string' || math.tag !== 'math') throw new Error('not one <math> element');
	return math;
}
