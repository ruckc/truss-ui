/**
 * Turns the MathML markup Temml writes into a plain tree that `MathNode.svelte` draws with Svelte elements, so no HTML string reaches
 * the page (no raw HTML insertion) and nothing outside MathML gets through. Dependency-free: `tex.ts` is the only module that names Temml.
 *
 * - Only MathML elements are kept. Any other element (Temml's `<span class="tml-eqn">` for `\begin{equation}` numbering) is replaced by
 *   its children.
 * - Event handler attributes, `href`, `src` and other link attributes are dropped.
 * - `style` attributes never reach the markup, which a Content-Security-Policy without `style-src 'unsafe-inline'` would block (#251):
 *   `color` and `background-color` become MathML's own `mathcolor` and `mathbackground` attributes, `display` on the root is implied
 *   by `display="block"`, and the rest (padding of aligned columns, the frame of `\boxed`) is kept in `css`, which the component applies
 *   through the CSSOM in the browser.
 */

/** One MathML element: its tag, its attributes, the declarations left from its `style` (applied through the CSSOM) and its children. */
export type MathTree = { tag: string; attrs: Record<string, string>; css: string; children: (MathTree | string)[] };

/** The MathML Core elements, plus `menclose` and `mlabeledtr`, which Temml writes. */
const TAGS = new Set(
	'math annotation annotation-xml maction menclose merror mfrac mi mlabeledtr mmultiscripts mn mo mover mpadded mphantom mprescripts mroot mrow ms mspace msqrt mstyle msub msubsup msup mtable mtd mtext mtr munder munderover none semantics'.split(' ')
);
/** Attributes that are never copied: event handlers, links and anything that loads a resource. */
const UNSAFE = /^(on|xlink:|xmlns)|^(href|src|style)$/i;
const TOKEN = /<\/([\w-]+)>|<([\w-]+)((?:\s+[\w:-]+="[^"]*")*)\s*>|([^<]+)/y;
const ATTR = /([\w:-]+)="([^"]*)"/g;
const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#x27': "'", '#39': "'" };
const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|#x27|#39);/g, (_, e: string) => ENTITY[e]);
/** `style` declarations that MathML has an attribute for. */
const AS_ATTR: Record<string, string> = { color: 'mathcolor', 'background-color': 'mathbackground' };

/** Splits a `style` value into the MathML attributes it maps to (set on `node.attrs` unless already there) and the rest, as CSS text. */
function styles(node: MathTree, style: string): void {
	const rest: string[] = [];
	for (const decl of style.split(';')) {
		const i = decl.indexOf(':');
		if (i < 1) continue;
		const prop = decl.slice(0, i).trim().toLowerCase();
		const value = decl.slice(i + 1).trim();
		const attr = AS_ATTR[prop];
		if (attr) node.attrs[attr] ??= value;
		// the root's `display: block math` is what `display="block"` already gives
		else if (!(node.tag === 'math' && prop === 'display')) rest.push(`${prop}: ${value}`);
	}
	node.css = rest.join('; ');
}

/**
 * Parses MathML markup (as `temml.renderToString` writes it: no comments, no self-closing tags, attribute values in double quotes) into a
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
			const node: MathTree = { tag: open, attrs: {}, css: '', children: [] };
			let style = '';
			for (const [, name, value] of attrs.matchAll(ATTR)) {
				if (name === 'style') style = unescape(value);
				else if (!UNSAFE.test(name)) node.attrs[name] = unescape(value);
			}
			styles(node, style);
			top.node.children.push(node);
			stack.push({ node, tag: open });
		} else stack.push({ node: top.node, tag: open });
	}
	const [math] = root.children;
	if (TOKEN.lastIndex !== markup.length || stack.length !== 1 || root.children.length !== 1 || typeof math === 'string' || math.tag !== 'math') throw new Error('not one <math> element');
	return math;
}
