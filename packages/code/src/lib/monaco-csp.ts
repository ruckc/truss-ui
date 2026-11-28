/**
 * Strict-CSP support for Monaco (`style-src 'self' 'nonce-…'`, no `'unsafe-inline'`). Monaco 0.57 knows no nonce: it creates `<style>`
 * elements with `document.createElement('style')`, sets `style` attributes with `setAttribute('style', …)`, and renders every text line
 * through `innerHTML` / `insertAdjacentHTML` strings that carry `style="top:…"`. All three are blocked by such a policy.
 *
 * `installMonacoCsp(nonce)` wraps those entry points (only once a nonce is known; without one nothing is touched). The wrappers are
 * page-wide functions, so every conversion is limited to Monaco's own DOM; anything else takes the browser's native path, where the
 * policy blocks `style` attributes in injected markup as usual:
 * - `Element.setAttribute('style', v)` becomes `el.style.cssText = v` (CSSOM, which CSP allows) only inside a Monaco root (`isMonacoDom`);
 * - `innerHTML = …` and `insertAdjacentHTML(…)` strings holding `style="…"` are parsed in a policy-free document (`DOMParser`), each
 *   style attribute is moved to the CSSOM, and the finished nodes are inserted, only when the target is inside a Monaco root.
 *   Monaco also renders lines into a detached scratch `<div>` and moves the result in; that target is in no root yet, so a detached
 *   target (a `<template>` included, its nodes go to `content`) is converted only for Monaco's own line markup: the string starts with
 *   `<div style="top:` / `width:` / `text-indent:` and every declaration is a layout property with a plain value (`SAFE_DECLARATION`).
 *   `position` is never on that list, with one exception judged on the parsed DOM (#296): the whitespace `<svg>` Monaco draws in a
 *   view-overlay line (`renderWhitespace`, by default inside a selection) may carry exactly `bottom:0`, `position:absolute`, `width` and
 *   `height`, when its parent is a top-level `<div style="top:…">` line and it holds nothing but `<path>` elements (`OVERLAY_SVG`).
 *   Residual risk of that exception: markup in a detached sink can put an absolutely positioned box of SVG paths under 100px tall (any width)
 *   (filled with any colour through the `fill` presentation attribute, which `style-src` does not govern) at the bottom edge of the
 *   nearest positioned ancestor, so it can cover other content and swallow clicks on it (UI redress); paths can draw letter shapes, so a
 *   painted decoy is possible, but it cannot hold `<text>`, links, `foreignObject` or any other element, cannot be moved by
 *   `top`/`left`/a non-zero `bottom`, cannot be `fixed`, and nothing else gets `position`.
 *   One exact string that is not Monaco's is also converted: SvelteKit's `#svelte-announcer` template (`KIT_ANNOUNCER`).
 * - `document.createElement('style')` gives the element the nonce before Monaco fills or inserts it. This one is not scoped: the
 *   element cannot be told apart from page code's when it is created (see the "residual risk" note in the truss-code README).
 */

import { cspNonce } from './csp.js';

interface Patches {
	setAttribute: Element['setAttribute'];
	innerHTML: PropertyDescriptor;
	insertAdjacentHTML: Element['insertAdjacentHTML'];
}
let current: { nonce: string; undo: Patches } | undefined;

const HAS_STYLE = /\sstyle\s*=/i;

/** What Monaco builds: its editor roots, plus the context view it appends to `body`. */
const MONACO_ROOT = '.monaco-editor, .monaco-diff-editor, .context-view';
/** Where Monaco's own line markup starts (viewLine, viewOverlays, the word-wrap measuring container). */
const MONACO_MARKUP = /^\s*<div style="(?:top|width|text-indent):/;
/**
 * The declarations Monaco writes into those strings, with the values it writes: positions and sizes, never colours, `position` or `display: none`.
 * A `Map`, so a property named `constructor` or `__proto__` finds nothing instead of an `Object.prototype` member.
 */
const SAFE_DECLARATION = new Map(Object.entries({
	// `bottom`: the selection pieces, `<div class="cslr …" style="top:…;bottom:…;left:…;width:…">` (#296)
	top: /^-?[\d.]+(px)?$/, bottom: /^-?[\d.]+(px)?$/, left: /^-?[\d.]+(px|%)?$/, width: /^[\d.]+(px|%)?$/, height: /^[\d.]+(px)?$/, 'line-height': /^[\d.]+(px)?$/,
	'text-indent': /^-?[\d.]+(px)?$/, display: /^inline-block$/, 'box-sizing': /^border-box$/, 'white-space': /^(nowrap|pre)$/, 'unicode-bidi': /^isolate$/
}));

/**
 * The only declarations allowed on Monaco's whitespace `<svg>` (`<svg style="bottom:0;position:absolute;width:…;height:…" … fill="…">`, #296), and only
 * in the shape `isOverlaySvg` checks. In place of the general list, so it cannot also take `top`, `left` or a non-zero `bottom`.
 * Its height is one editor line, so it is capped below 100px: an svg in this shape can only ever cover a line-height strip at the bottom
 * of its positioned ancestor, never the page (its width follows the line's whitespace, so it stays the general width pattern).
 */
const OVERLAY_SVG = new Map([['bottom', /^0(px)?$/], ['position', /^absolute$/], ['width', SAFE_DECLARATION.get('width')!], ['height', /^\d{1,2}(\.\d+)?(px)?$/]]);

/**
 * Whether `el` is Monaco's whitespace `<svg>` in its exact place: the child of a view-overlay line (a top-level `<div style="top:…">`)
 * holding only `<path>` elements. Judged on the parsed nodes.
 */
const isOverlaySvg = (el: Element, body: HTMLElement): boolean => {
	const line = el.parentElement;
	return el instanceof SVGSVGElement && line instanceof HTMLDivElement && line.parentElement === body && /^top:/.test(line.getAttribute('style') ?? '') &&
		[...el.querySelectorAll('*')].every((c) => c instanceof SVGPathElement);
};

/** The page-free document a style-bearing string is parsed in (no browsing context, so no CSP applies while parsing). */
const parse = (html: string): HTMLElement => new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html').body;

/**
 * Whether every element the parser produced with a `style` attribute holds only declarations Monaco writes itself. This checks the parsed
 * DOM, not the string: the HTML parser accepts forms a string scan misses (`<b/style="…">`, entity-encoded values), so only what the
 * browser would actually apply is judged.
 */
function onlyMonacoDeclarations(body: HTMLElement): boolean {
	for (const el of body.querySelectorAll('[style]')) {
		const allowed = isOverlaySvg(el, body) ? OVERLAY_SVG : SAFE_DECLARATION;
		for (const d of el.getAttribute('style')!.split(';')) {
			if (!d.trim()) continue;
			const i = d.indexOf(':');
			if (!(i > 0 && allowed.get(d.slice(0, i).trim().toLowerCase())?.test(d.slice(i + 1).trim()))) return false;
		}
	}
	return true;
}

/** Whether `node` is part of Monaco's own DOM: inside an editor root or the context view. */
export function isMonacoDom(node: Node | null): boolean {
	const el = node instanceof Element ? node : node?.parentElement;
	return !!el?.closest(MONACO_ROOT);
}

/**
 * SvelteKit's own screen-reader announcer, `<div id="svelte-announcer" … style="…">`, is a static template with an inline style (a visually hidden
 * element). Before the shim was scoped it was converted along with everything else, so keep it working: this exact string, and no other style attribute.
 */
const KIT_ANNOUNCER = '<div id="svelte-announcer" aria-live="assertive" aria-atomic="true" style="position: absolute; left: 0; top: 0; clip: rect(0 0 0 0); clip-path: inset(50%); overflow: hidden; white-space: nowrap; width: 1px; height: 1px">';
// exactly the announcer: the only element the parser gives a style attribute is the announcer itself
const isKitAnnouncer = (html: string, body: HTMLElement): boolean => html.startsWith(KIT_ANNOUNCER) && body.querySelectorAll('[style]').length === 1;

/** Whether a style string may be converted for this target: Monaco's DOM, or a detached scratch element given Monaco's own markup. */
function mayConvert(target: Element | null, html: string): boolean {
	if (isMonacoDom(target)) return true;
	if (!target || target.isConnected) return false;
	const body = parse(html);
	return (MONACO_MARKUP.test(html) && onlyMonacoDeclarations(body)) || isKitAnnouncer(html, body);
}

/** Parses `html` in a policy-free document and replaces every `style="…"` attribute with the equivalent CSSOM declarations. */
function toFragment(html: string): DocumentFragment {
	// DOMParser documents have no browsing context, so no CSP applies to the attributes while parsing (a <template> in the page is not exempt)
	const body = parse(html);
	for (const el of body.querySelectorAll<HTMLElement | SVGElement>('[style]')) {
		const css = el.getAttribute('style')!;
		el.removeAttribute('style');
		el.style.cssText = css;
	}
	const frag = document.createDocumentFragment();
	frag.append(...body.childNodes);
	return frag;
}

/** Wraps Monaco's style creation so that it works under a nonce-only `style-src`. Idempotent; a later call replaces the nonce. Returns `uninstallMonacoCsp`. */
export function installMonacoCsp(nonce: string | undefined): () => void {
	if (!nonce || typeof document === 'undefined') return uninstallMonacoCsp;
	if (current) {
		current.nonce = nonce;
		return uninstallMonacoCsp;
	}
	const undo: Patches = {
		setAttribute: Element.prototype.setAttribute,
		innerHTML: Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML')!,
		insertAdjacentHTML: Element.prototype.insertAdjacentHTML
	};
	const state = (current = { nonce, undo });
	const rawSet = undo.innerHTML.set as (this: Element, v: unknown) => void;
	const create = document.createElement;
	(document as { createElement: unknown }).createElement = function (this: Document, ...args: Parameters<Document['createElement']>) {
		const el = create.apply(this, args);
		if (String(args[0]).toLowerCase() === 'style') (el as HTMLStyleElement).nonce = state.nonce;
		return el;
	} as Document['createElement'];
	Element.prototype.setAttribute = function (this: Element, name: string, value: string) {
		if (String(name).toLowerCase() === 'style' && 'style' in this && isMonacoDom(this)) (this as HTMLElement).style.cssText = String(value);
		else undo.setAttribute.call(this, name, value);
	};
	Object.defineProperty(Element.prototype, 'innerHTML', {
		...undo.innerHTML,
		set(this: Element, v: unknown) {
			const html = String(v);
			if (!HAS_STYLE.test(html) || !mayConvert(this, html)) rawSet.call(this, v);
			else (this instanceof HTMLTemplateElement ? this.content : this).replaceChildren(toFragment(html));
		}
	});
	Element.prototype.insertAdjacentHTML = function (this: Element, where: InsertPosition, v: string) {
		const html = String(v);
		// beforebegin / afterend put the markup next to the target, so it is the parent that has to be Monaco's
		const beside = /^(beforebegin|afterend)$/i.test(String(where));
		if (!HAS_STYLE.test(html) || !mayConvert(beside ? this.parentElement : this, html)) return undo.insertAdjacentHTML.call(this, where, v);
		const frag = toFragment(html);
		switch (String(where).toLowerCase()) {
			case 'beforebegin': this.before(frag); break;
			case 'afterbegin': this.prepend(frag); break;
			case 'beforeend': this.append(frag); break;
			default: this.after(frag);
		}
	};
	return uninstallMonacoCsp;
}

/** Restores the browser's own functions. Meant for tests; Monaco is global, so the editors leave the wrappers installed. */
export function uninstallMonacoCsp(): void {
	if (!current) return;
	const { undo } = current;
	current = undefined;
	delete (document as { createElement?: unknown }).createElement;
	Element.prototype.setAttribute = undo.setAttribute;
	Object.defineProperty(Element.prototype, 'innerHTML', undo.innerHTML);
	Element.prototype.insertAdjacentHTML = undo.insertAdjacentHTML;
}

/** Whether the wrappers are installed. */
export const monacoCspInstalled = (): boolean => !!current;

/** Called while a component initialises: installs the wrappers when the page has a CSP nonce (`setCspNonce`, `configureCsp` or the `csp-nonce` meta tag). A no-op without one. */
export function prepareMonacoCsp(): void {
	installMonacoCsp(cspNonce());
}
